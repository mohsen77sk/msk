import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { BillingService, StoreService } from '@msk/mirza/shell/core/store';
import { catchError, combineLatest, distinctUntilChanged, filter, map, of, startWith, switchMap, timer } from 'rxjs';

@Component({
  selector: 'mz-subscription-banner',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (billing.status(); as status) {
      @if (
        status.state === 'grace' ||
        status.state === 'expired' ||
        ((status.state === 'trial' || status.state === 'active') && (status.daysLeft ?? 8) <= 7)
      ) {
        <div
          role="status"
          dir="rtl"
          class="flex flex-wrap items-center justify-center gap-3 px-4 py-3 text-sm print:hidden"
          [class.bg-amber-100]="status.state === 'active' || status.state === 'trial'"
          [class.text-amber-950]="status.state === 'active' || status.state === 'trial'"
          [class.bg-red-100]="status.state === 'grace' || status.state === 'expired'"
          [class.text-red-950]="status.state === 'grace' || status.state === 'expired'"
        >
          @if (status.state === 'grace') {
            <span>اشتراک به پایان رسیده است؛ برای ادامه استفاده پس از مهلت تمدید، اشتراک را تمدید کنید.</span>
          } @else if (status.state === 'expired') {
            <span>اشتراک پایان یافته است. ثبت فروش، خرید و هزینه جدید و مشاهده گزارش‌ها نیاز به تمدید دارد.</span>
          } @else {
            <span>{{ status.daysLeft?.toLocaleString('fa-IR') }} روز از اشتراک باقی مانده</span>
          }
          <a class="font-bold underline" routerLink="/panel/settings/subscription">مشاهده و تمدید اشتراک</a>
        </div>
      }
    }
  `,
})
export class SubscriptionBannerComponent {
  readonly billing = inject(BillingService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const storeId$ = inject(StoreService).currentStore$.pipe(
      map((store) => store?.id),
      distinctUntilChanged(),
    );
    const page$ = this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
      map((url) => url.startsWith('/panel') || url.startsWith('/pos')),
      distinctUntilChanged(),
    );
    combineLatest([storeId$, page$])
      .pipe(
        switchMap(([id, inPanel]) => {
          this.billing.status.set(null);
          if (!id || !inPanel) return of(null);
          // Refresh long-lived POS sessions and cancel requests on store changes.
          return timer(0, 60_000).pipe(switchMap(() => this.billing.load().pipe(catchError(() => of(null)))));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
