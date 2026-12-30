import { TranslocoDirective } from '@jsverse/transloco';
import { provideMessagesTranslations } from '@msk/mirza/shell/core/notifications';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import {
  BillingPlan,
  BillingService,
  StoreAccessService,
  StoreService,
  SubscriptionPayment,
} from '@msk/mirza/shell/core/store';
import { MatIconModule } from '@angular/material/icon';
import { toSignal } from '@angular/core/rxjs-interop';
import { UserService } from '@msk/mirza/shell/core/user';
import { persianDate, persianDigits } from './subscription-format';
import { catchError, distinctUntilChanged, finalize, forkJoin, map, Observable, of, switchMap, tap } from 'rxjs';

@Component({
  selector: 'mz-subscription',
  providers: [provideMessagesTranslations()],
  imports: [TranslocoDirective, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './subscription.component.html',
  styleUrl: './subscription.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionComponent implements OnInit {
  readonly billing = inject(BillingService);
  readonly user = toSignal(inject(UserService).user$);
  readonly date = persianDate;
  readonly digits = persianDigits;
  readonly stateIcons = {
    trial: 'hourglass_top',
    active: 'verified',
    grace: 'schedule',
    expired: 'error_outline',
    complimentary: 'redeem',
  };
  readonly access = inject(StoreAccessService);
  private readonly stores = inject(StoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly isResult = this.route.snapshot.data['billingResult'] === true;
  readonly ref = this.route.snapshot.queryParamMap.get('ref');
  readonly resultStatus = this.route.snapshot.queryParamMap.get('status');
  readonly payments = signal<SubscriptionPayment[]>([]);
  readonly loading = signal(true);
  readonly paying = signal(false);
  readonly error = signal('');
  readonly historyError = signal(false);
  readonly confirmed = signal(false);
  readonly stateLabels = {
    trial: 'دوره آزمایشی رایگان',
    active: 'فعال',
    grace: 'مهلت تمدید',
    expired: 'پایان‌یافته',
    complimentary: 'اشتراک هدیه',
  };
  readonly paymentLabels = { pending: 'در انتظار پرداخت', paid: 'موفق', failed: 'ناموفق', cancelled: 'لغوشده' };
  readonly planLabels = { monthly: 'ماهانه', yearly: 'سالانه', complimentary: 'هدیه' };

  ngOnInit() {
    // The callback carries the paid store's ID. Recover it if another tab changed
    // the selected store while the customer was at the gateway.
    const returnStore = Number(this.route.snapshot.queryParamMap.get('store'));
    const prepare: Observable<unknown> =
      this.isResult && returnStore && returnStore !== this.stores.currentStore?.id
        ? this.stores.getAll().pipe(
            tap((stores) => {
              const store = stores.find((item) => item.id === returnStore);
              if (!store) throw new Error('Store unavailable');
              this.stores.currentStore = store;
            }),
          )
        : of(null);
    prepare
      .pipe(
        switchMap(() => this.stores.currentStore$),
        map((store) => store?.id),
        distinctUntilChanged(),
        switchMap((storeId) => {
          this.loading.set(true);
          this.error.set('');
          this.historyError.set(false);
          this.confirmed.set(false);
          this.payments.set([]);
          this.billing.status.set(null);
          if (!storeId) {
            this.loading.set(false);
            return of(null);
          }
          return this.access.load().pipe(
            switchMap(() =>
              forkJoin({
                status: this.billing.load(),
                payments: this.access.can('billing.manage')
                  ? this.billing.history().pipe(
                      catchError(() => {
                        this.historyError.set(true);
                        return of([] as SubscriptionPayment[]);
                      }),
                    )
                  : of([] as SubscriptionPayment[]),
              }),
            ),
            tap(({ payments }) => {
              this.payments.set(payments);
              this.confirmed.set(
                this.resultStatus === 'ok' &&
                  !!this.ref &&
                  payments.some((p) => p.status === 'paid' && p.refId === this.ref),
              );
            }),
            catchError(() => {
              this.error.set('دریافت اطلاعات اشتراک ناموفق بود. دوباره تلاش کنید.');
              return of(null);
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: () => {
          this.error.set('فروشگاه این پرداخت در دسترس نیست.');
          this.loading.set(false);
        },
      });
  }

  reload() {
    window.location.reload();
  }
  number(value: number) {
    return value.toLocaleString('fa-IR');
  }

  pay(plan: BillingPlan) {
    if (this.paying() || !this.access.can('billing.manage')) return;
    this.paying.set(true);
    this.error.set('');
    this.billing
      .checkout(plan)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.paying.set(false)),
      )
      .subscribe({
        next: ({ paymentUrl }) => window.location.assign(paymentUrl),
        error: () => this.error.set('اتصال به درگاه پرداخت ناموفق بود. دوباره تلاش کنید.'),
      });
  }
}
