import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  viewChild,
  DestroyRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewEncapsulation,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { SnappfoodResyncDialogComponent } from './snappfood-resync-dialog.component';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatMenuModule } from '@angular/material/menu';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MskDatepickerTouchUiDirective } from '@msk/shared/directives/datepicker-touch-ui';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { normalizeDigits } from '@msk/shared/utils/number';
import { earliestResyncDay, failureTime, orderDayLabel, persianDigits, tehranPickerDate } from './snappfood-format';
import { RouterLink } from '@angular/router';
import { StoreAccessService, StoreService } from '@msk/mirza/shell/core/store';
import {
  Observable,
  Subject,
  Subscription,
  distinctUntilChanged,
  finalize,
  map,
  of,
  defaultIfEmpty,
  take,
  takeUntil,
} from 'rxjs';
import { SnappfoodMappingsComponent } from './snappfood-mappings.component';
import { SnappfoodLookupComponent } from './snappfood-lookup.component';
import { errorMessage, orderReasons } from './snappfood.errors';
import { SnappfoodService } from './snappfood.service';
import {
  AccountPatch,
  FailedOrder,
  LookupItem,
  SetupStep,
  SnappfoodAccount,
  Vendor,
  firstOpenStep,
  localDateTime,
  missingStep,
  stateLabels,
  validImportDate,
} from './snappfood.types';

@Component({
  selector: 'mz-snappfood',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatMenuModule,
    MatDatepickerModule,
    MskDatepickerTouchUiDirective,
    RouterLink,
    SnappfoodMappingsComponent,
    SnappfoodLookupComponent,
  ],
  templateUrl: './snappfood.component.html',
  styleUrl: './snappfood.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class SnappfoodComponent implements OnInit, OnDestroy {
  private readonly confirmation = inject(MskConfirmationService);
  readonly digits = persianDigits;
  private readonly api = inject(SnappfoodService);
  readonly access = inject(StoreAccessService);
  private readonly stores = inject(StoreService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextChanged = new Subject<void>();
  readonly configured = signal<boolean | null>(null);
  readonly accounts = signal<SnappfoodAccount[]>([]);
  readonly account = signal<SnappfoodAccount | null>(null);
  readonly screen = signal<'list' | 'wizard' | 'account' | 'mappings'>('list');
  readonly step = signal<SetupStep>('login');
  readonly busy = signal(false);
  readonly mappingBusy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly vendors = signal<Vendor[]>([]);
  private ordersRequest?: Subscription;
  readonly orders = signal<FailedOrder[]>([]);
  readonly loadingOrders = signal(false);
  readonly ordersError = signal('');
  readonly mappingDirty = signal(false);
  readonly settingsDirty = signal(false);
  readonly changingPassword = signal(false);
  readonly paymentPicker = signal(false);
  readonly labels = stateLabels;
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly failedSection = viewChild<ElementRef<HTMLElement>>('failedSection');
  readonly hasRetryable = computed(() => this.orders().some((order) => order.canRetry !== false));
  readonly failureTime = failureTime;
  readonly orderDayLabel = orderDayLabel;

  readonly steps: { id: SetupStep; label: string }[] = [
    { id: 'login', label: 'ورود' },
    { id: 'mappings', label: 'محصولات' },
    { id: 'settings', label: 'تنظیمات' },
    { id: 'review', label: 'فعال‌سازی' },
  ];
  username = '';
  password = '';
  vendorId = '';
  label = '';
  paymentTypeId: number | null = null;
  readonly paymentTitle = signal('');
  inventoryMode: 'skip' | 'apply' | null = null;
  importFrom = localDateTime();
  focusId = '';
  get maxDate() {
    return new Date();
  }
  get minDate() {
    return new Date(Date.now() - 30 * 86400000);
  }

  get importDate(): Date | null {
    const date = new Date(this.importFrom.slice(0, 10) + 'T00:00');
    return Number.isFinite(date.getTime()) ? date : null;
  }
  setImportDate(date: Date | null) {
    if (!date || !Number.isFinite(date.getTime())) return;
    this.importFrom = localDateTime(date).slice(0, 10) + 'T' + this.importFrom.slice(11);
    this.settingsDirty.set(true);
  }
  setImportTime(time: string) {
    this.importFrom = this.importFrom.slice(0, 10) + 'T' + normalizeDigits(time);
    this.settingsDirty.set(true);
  }

  ngOnInit() {
    this.stores.currentStore$
      .pipe(
        map((store) => store?.id),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.contextChanged.next();
        this.clearCredentials();
        this.account.set(null);
        this.accounts.set([]);
        this.orders.set([]);
        this.mappingDirty.set(false);
        this.settingsDirty.set(false);
        this.mappingBusy.set(false);
        this.screen.set('list');
        this.configured.set(null);
        this.error.set('');
        this.notice.set('');
        this.load();
      });
  }
  ngOnDestroy() {
    this.clearCredentials();
    this.contextChanged.complete();
  }
  clearCredentials() {
    this.password = '';
    this.username = '';
    this.vendorId = '';
    this.vendors.set([]);
    this.changingPassword.set(false);
  }
  private run<T>(request: Observable<T>, next: (value: T) => void) {
    if (this.busy() || !this.access.can('settings.manage')) return;
    this.busy.set(true);
    this.error.set('');
    request
      .pipe(
        takeUntil(this.contextChanged),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next,
        error: (error: { code: string; missing?: string[] }) => {
          this.error.set(errorMessage(error.code));
          if (error.code === 'SETUP_INCOMPLETE') {
            this.screen.set('wizard');
            this.step.set(missingStep(error.missing ?? []));
          }
        },
      });
  }
  load() {
    if (!this.access.can('settings.manage')) return;
    this.run(this.api.accounts(), (result) => {
      this.configured.set(result.configured);
      this.accounts.set(result.accounts);
    });
  }
  refreshAccount() {
    // No cached store/account data; cancel all reads when the selected store changes.
    this.api
      .accounts()
      .pipe(takeUntil(this.contextChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ accounts }) => {
          this.accounts.set(accounts);
          const current = accounts.find((item) => item.id === this.account()?.id);
          if (current) this.account.set(current);
        },
        error: (error) => this.error.set(errorMessage(error.code)),
      });
  }
  private confirm(message: string, label = 'خروج بدون ذخیره'): Observable<boolean> {
    return this.confirmation
      .open({
        title: 'تأیید عملیات',
        message,
        actions: { confirm: { label }, cancel: { label: 'انصراف' } },
      })
      .afterClosed()
      .pipe(
        take(1),
        map((result) => result === 'confirmed'),
        takeUntil(this.contextChanged),
        takeUntilDestroyed(this.destroyRef),
        defaultIfEmpty(false),
      );
  }
  canLeave(): Observable<boolean> {
    if (this.busy() || this.mappingBusy())
      return this.confirm(
        'عملیات در حال انجام است؛ از این صفحه خارج می‌شوید؟ نتیجه را پس از بازگشت بررسی کنید.',
        'خروج',
      );
    return this.mappingDirty() || this.settingsDirty()
      ? this.confirm('تغییرات ذخیره نشده‌اند. بدون ذخیره خارج می‌شوید؟')
      : of(true);
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.mappingDirty() || this.settingsDirty() || this.busy() || this.mappingBusy()) {
      event.preventDefault();
      event.returnValue = '';
    }
    // pagehide/destroy clear the secret after an actual departure, not a cancelled prompt.
  }
  @HostListener('window:pagehide')
  pageHide() {
    this.clearCredentials();
  }
  back() {
    this.canLeave().subscribe((allowed) => {
      if (!allowed) return;
      this.contextChanged.next();
      this.clearCredentials();
      this.account.set(null);
      this.mappingDirty.set(false);
      this.settingsDirty.set(false);
      this.mappingBusy.set(false);
      this.screen.set('list');
      this.notice.set('');
      this.load();
    });
  }
  add() {
    this.clearCredentials();
    this.account.set(null);
    this.step.set('login');
    this.screen.set('wizard');
    this.error.set('');
    this.notice.set('');
  }
  open(account: SnappfoodAccount, showFailed = false) {
    this.account.set(account);
    this.fillSettings(account);
    this.error.set('');
    this.notice.set('');
    if (account.state === 'setup' && !showFailed) {
      this.step.set(firstOpenStep(account));
      this.screen.set('wizard');
    } else {
      this.screen.set('account');
      this.loadOrders();
    }
  }
  orderFailure(order: FailedOrder) {
    const reason = order.reason ?? 'OTHER';
    const sentence = Object.prototype.hasOwnProperty.call(orderReasons, reason)
      ? orderReasons[reason]
      : orderReasons.OTHER;
    const time = order.lastAttemptAt ?? order.orderedAt;
    return time ? `${failureTime(time)}: ${sentence}` : sentence;
  }

  showFailed(item: SnappfoodAccount) {
    if (this.screen() === 'list') this.open(item, true);
    afterNextRender(
      () => {
        const section = this.failedSection()?.nativeElement;
        section?.focus({ preventScroll: true });
        section?.scrollIntoView({ block: 'start' });
      },
      { injector: this.injector },
    );
  }

  isTooOldForResync(instant: string) {
    return tehranPickerDate(new Date(instant)) < earliestResyncDay(tehranPickerDate(new Date(Date.now())));
  }

  openResync(item: SnappfoodAccount, initialInstant?: string | null, suggested = false) {
    if (this.busy() || item.state !== 'active' || !this.access.can('settings.manage')) return;
    if (this.screen() === 'list') this.open(item);
    const ref = this.dialog.open(SnappfoodResyncDialogComponent, {
      data: { id: item.id, initialInstant, suggested },
      direction: 'rtl',
      width: '26rem',
      maxWidth: 'calc(100vw - 24px)',
    });
    const refresh = ref.componentInstance.refreshed.subscribe(() => {
      this.refreshAccount();
      this.loadOrders();
    });
    ref
      .afterClosed()
      .pipe(
        takeUntil(this.contextChanged),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          refresh.unsubscribe();
          ref.close();
        }),
      )
      .subscribe();
  }
  login() {
    if (this.busy()) return;
    if (!/^09\d{9}$/.test(this.username) || !this.password || (this.vendors().length && !this.vendorId)) {
      this.error.set('شماره موبایل، رمز عبور و فروشگاه را بررسی کنید.');
      return;
    }
    const account = this.account();
    if (account) {
      this.run(this.api.credentials(account.id, this.password, this.username), ({ account: saved }) => {
        this.clearCredentials();
        this.account.set(saved);
        this.step.set(firstOpenStep(saved));
      });
      this.password = '';
      return;
    }
    this.run(this.api.connect(this.username, this.password, this.vendorId || undefined), (result) => {
      if (result.status === 'choose_vendor') {
        this.vendors.set(result.vendors);
        this.vendorId = '';
      } else {
        this.clearCredentials();
        this.account.set(result.account);
        this.fillSettings(result.account);
        this.step.set(firstOpenStep(result.account));
      }
    });
    // Kept only on this component while choosing a vendor; never persisted or logged.
  }
  restartLogin() {
    this.clearCredentials();
    this.error.set('');
  }
  fillSettings(account: SnappfoodAccount) {
    this.label = account.label;
    this.paymentTypeId = account.settings.paymentTypeId;
    this.paymentTitle.set(this.paymentTypeId ? `نوع پرداخت شماره ${this.paymentTypeId.toLocaleString('fa-IR')}` : '');
    if (this.paymentTypeId) {
      const id = this.paymentTypeId;
      this.api
        .paymentType(id)
        .pipe(takeUntil(this.contextChanged), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (item) => {
            if (this.account()?.id === account.id && this.paymentTypeId === id) this.paymentTitle.set(item.name);
          },
          error: () => {
            /* The saved ID stays visible; the picker can be used to retry. */
          },
        });
    }
    this.inventoryMode = account.settings.inventoryMode;
    this.importFrom = account.settings.importFrom
      ? localDateTime(new Date(account.settings.importFrom))
      : localDateTime();
    this.settingsDirty.set(false);
    this.paymentPicker.set(false);
  }
  choosePayment(item: LookupItem) {
    this.paymentTypeId = item.id;
    this.paymentTitle.set(item.name);
    this.paymentPicker.set(false);
    this.settingsDirty.set(true);
  }
  goStep(step: SetupStep) {
    if (!this.account() || this.busy() || this.mappingBusy()) return;
    this.canLeave().subscribe((allowed) => {
      if (!allowed) return;
      this.clearCredentials();
      this.mappingDirty.set(false);
      this.settingsDirty.set(false);
      this.fillSettings(this.account()!);
      this.step.set(step);
      this.error.set('');
    });
  }
  saveSettings() {
    const account = this.account();
    if (
      !account ||
      !this.paymentTypeId ||
      !this.inventoryMode ||
      (account.state === 'setup' && !validImportDate(this.importFrom))
    ) {
      this.error.set('نوع پرداخت و وضعیت کسر موجودی را انتخاب کنید. تاریخ باید بین اکنون و ۳۰ روز قبل باشد.');
      return;
    }
    const patch: AccountPatch = {
      label: this.label.trim(),
      paymentTypeId: this.paymentTypeId,
      inventoryMode: this.inventoryMode,
    };
    if (account.state === 'setup') patch.importFrom = new Date(this.importFrom).toISOString();
    this.run(this.api.update(account.id, patch), ({ account: saved }) => {
      this.account.set(saved);
      this.fillSettings(saved);
      this.notice.set('تنظیمات ذخیره شد.');
      if (this.screen() === 'wizard') this.step.set('review');
    });
  }
  showMappings(externalVariationId = '') {
    this.canLeave().subscribe((allowed) => {
      if (!allowed) return;
      this.clearCredentials();
      this.settingsDirty.set(false);
      this.mappingDirty.set(false);
      this.focusId = externalVariationId;
      this.screen.set('mappings');
      this.error.set('');
    });
  }
  closeMappings() {
    this.canLeave().subscribe((allowed) => {
      if (!allowed) return;
      this.mappingDirty.set(false);
      this.mappingBusy.set(false);
      this.focusId = '';
      const account = this.account();
      if (account) this.open(account);
    });
  }
  activate() {
    const account = this.account();
    if (!account) return;
    this.run(this.api.activate(account.id), ({ account: saved }) => {
      this.account.set(saved);
      this.screen.set('account');
      this.notice.set('اتصال فعال شد.');
      this.loadOrders();
    });
  }
  pause() {
    const account = this.account();
    if (!account) return;
    this.run(this.api.pause(account.id), ({ account: saved }) => this.account.set(saved));
  }
  disconnect() {
    const account = this.account();
    if (!account || this.busy()) return;
    this.confirm(
      'اتصال قطع شود؟ دریافت سفارش متوقف و رمز عبور حذف می‌شود؛ اتصال محصولات و فروش‌های قبلی باقی می‌مانند.',
      'قطع اتصال',
    ).subscribe((allowed) => {
      if (!allowed || this.account()?.id !== account.id) return;
      this.run(this.api.disconnect(account.id), ({ account: saved }) => {
        this.clearCredentials();
        this.account.set(saved);
        this.fillSettings(saved);
        this.notice.set('اتصال قطع شد. اتصال محصولات و فروش‌های قبلی باقی مانده‌اند.');
      });
    });
  }
  changePassword() {
    const account = this.account();
    if (!account || !this.password || this.busy()) return;
    this.run(this.api.credentials(account.id, this.password), ({ account: saved }) => {
      this.account.set(saved);
      this.clearCredentials();
      this.notice.set('رمز عبور به‌روزرسانی شد.');
    });
    this.password = '';
  }
  loadOrders() {
    const account = this.account();
    if (!account) return;
    this.orders.set([]);
    this.ordersRequest?.unsubscribe();
    this.ordersError.set('');
    this.loadingOrders.set(true);
    this.ordersRequest = this.api
      .failedOrders(account.id)
      .pipe(
        takeUntil(this.contextChanged),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingOrders.set(false)),
      )
      .subscribe({
        next: ({ items }) => this.orders.set(items),
        error: (error) =>
          this.ordersError.set(
            error.code === 'UNKNOWN' ? 'دریافت سفارش‌های ناموفق ممکن نشد.' : errorMessage(error.code),
          ),
      });
  }
  retry(ids?: number[]) {
    const account = this.account();
    if (!account) return;
    this.run(this.api.retry(account.id, ids), (result) => {
      this.notice.set(
        `${result.succeeded.toLocaleString('fa-IR')} سفارش موفق و ${result.failed.toLocaleString('fa-IR')} سفارش ناموفق بود.`,
      );
      if (result.skipped)
        this.notice.update(
          (text) => `${text} جزئیات ${persianDigits(result.skipped)} سفارش برای تلاش دوباره ذخیره نشده است.`,
        );
      this.loadOrders();
      this.refreshAccount();
    });
  }
  sync() {
    const account = this.account();
    if (!account) return;
    this.run(this.api.sync(account.id), ({ started }) =>
      this.notice.set(
        started ? 'دریافت سفارش شروع شد؛ کمی بعد وضعیت را تازه کنید.' : 'دریافت سفارش از قبل در حال انجام است.',
      ),
    );
  }
  date(value: string | null, withTime = true) {
    return value && Number.isFinite(new Date(value).getTime())
      ? new Intl.DateTimeFormat('fa-IR', {
          dateStyle: 'medium',
          ...(withTime ? { timeStyle: 'short' as const } : {}),
        }).format(new Date(value))
      : 'هنوز دریافت نشده';
  }
}
