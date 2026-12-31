import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SnappfoodResyncDialogComponent } from './snappfood-resync-dialog.component';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from 'ngx-material-date-fns-adapter';
import { faIR } from 'date-fns-jalali/locale';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { MskMediaWatcherService } from '@msk/shared/services/media-watcher';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StoreAccessService, StoreService } from '@msk/mirza/shell/core/store';
import { BehaviorSubject, Subject, of, throwError, firstValueFrom, Observable } from 'rxjs';
import { SnappfoodComponent } from './snappfood.component';
import { SnappfoodService } from './snappfood.service';
import { SnappfoodAccount, firstOpenStep, localDateTime, missingStep, validImportDate } from './snappfood.types';
import { snappfoodUnsavedGuard } from './snappfood.guard';

const account = (): SnappfoodAccount => ({
  id: 'account-1',
  label: 'فروشگاه تست',
  vendorId: 'vendor-1',
  vendorTitle: 'فروشگاه',
  usernameMasked: '09***12',
  state: 'setup',
  credentialsValid: true,
  settings: { userId: 1, paymentTypeId: null, inventoryMode: null, importFrom: null, autoCreateProducts: false },
  counts: { products: 2, unmapped: 2, failedOrders: 0 },
  lastSuccessAt: null,
  lastError: null,
});

describe('Snappfood setup and account flow', () => {
  afterEach(() => jest.restoreAllMocks());
  let store: BehaviorSubject<{ id: number }>;
  let api: Record<string, jest.Mock>;
  let confirm: jest.Mock;
  let access: { can: jest.Mock };
  beforeEach(() => {
    confirm = jest.fn(() => ({ afterClosed: () => of('cancelled') }));
    store = new BehaviorSubject({ id: 1 });
    access = { can: jest.fn(() => true) };
    api = {
      accounts: jest.fn(() => of({ configured: true, accounts: [account()] })),
      paymentType: jest.fn(() => of({ id: 7, name: 'اسنپ‌فود' })),
      connect: jest.fn(() => of({ status: 'connected', account: account() })),
      update: jest.fn(),
      activate: jest.fn(),
      credentials: jest.fn(),
      refresh: jest.fn(() => of({ products: 0, added: 0, removed: 0 })),
      mappings: jest.fn(() => of({ items: [] })),
      failedOrders: jest.fn(() => of({ items: [] })),
      disconnect: jest.fn(),
      pause: jest.fn(),
      sync: jest.fn(),
      retry: jest.fn(),
      resyncDay: jest.fn(),
    };
    TestBed.configureTestingModule({
      imports: [SnappfoodComponent],
      providers: [
        provideRouter([]),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: faIR },
        { provide: MskMediaWatcherService, useValue: { onMediaChange$: of({ matchingAliases: [] }) } },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRT' },
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: MskConfirmationService, useValue: { open: confirm } },
        { provide: SnappfoodService, useValue: api },
        { provide: StoreAccessService, useValue: access },
        { provide: StoreService, useValue: { currentStore$: store } },
      ],
    });
  });
  function setup() {
    const fixture = TestBed.createComponent(SnappfoodComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows only the disabled message when the connector is not configured', () => {
    api['accounts'].mockReturnValue(of({ configured: false, accounts: [] }));
    const fixture = setup();
    expect(fixture.nativeElement.textContent).toContain('اتصال اسنپ‌فود هنوز فعال نشده');
    expect(fixture.nativeElement.querySelector('button, form')).toBeNull();
    expect(fixture.nativeElement.querySelector('header a').textContent.trim()).toBe('بازگشت');
  });
  it('does not call the API without settings.manage', () => {
    access.can.mockReturnValue(false);
    setup();
    expect(api['accounts']).not.toHaveBeenCalled();
  });
  it('chooses a vendor by repeating the credentials from memory and clears them on success', () => {
    const fixture = setup();
    const page = fixture.componentInstance;
    api['connect'].mockReturnValueOnce(
      of({ status: 'choose_vendor', vendors: [{ id: 'v2', title: 'شعبه دوم', code: '2' }] }),
    );
    const local = jest.spyOn(Storage.prototype, 'setItem');
    page.add();
    page.username = '09123456789';
    page.password = 'test-only';
    page.login();
    fixture.detectChanges();
    expect(page.vendors()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('mat-select[name=vendor]')).toBeTruthy();
    page.vendorId = 'v2';
    page.login();
    expect(api['connect'].mock.calls[1][2]).toBe('v2');
    expect(api['connect'].mock.calls[1][1] === api['connect'].mock.calls[0][1]).toBe(true);
    expect(page.password).toBe('');
    expect(page.step()).toBe('mappings');
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });
  it('completes login, mapping, settings, review and activation', () => {
    const page = setup().componentInstance;
    page.add();
    page.username = '09123456789';
    page.password = 'test-only';
    page.login();
    expect(page.step()).toBe('mappings');
    const mapped = { ...account(), counts: { products: 2, unmapped: 0, failedOrders: 0 } };
    api['accounts'].mockReturnValue(of({ configured: true, accounts: [mapped] }));
    page.refreshAccount();
    page.goStep('settings');
    expect(page.step()).toBe('settings');
    page.choosePayment({ id: 7, name: 'اسنپ‌فود' });
    page.inventoryMode = 'skip';
    const saved = {
      ...mapped,
      settings: {
        ...mapped.settings,
        paymentTypeId: 7,
        inventoryMode: 'skip' as const,
        importFrom: new Date().toISOString(),
      },
    };
    api['update'].mockReturnValue(of({ account: saved }));
    page.saveSettings();
    expect(page.step()).toBe('review');
    expect(page.settingsDirty()).toBe(false);
    expect(api['update'].mock.calls[0][1]).toMatchObject({ paymentTypeId: 7, inventoryMode: 'skip' });
    expect(api['update'].mock.calls[0][1].importFrom).toMatch(/Z$/);
    api['activate'].mockReturnValue(of({ account: { ...saved, state: 'active' } }));
    page.activate();
    expect(page.screen()).toBe('account');
    expect(page.account()?.state).toBe('active');
  });
  it('resumes at the first open step and redirects SETUP_INCOMPLETE to missing mappings', () => {
    const page = setup().componentInstance;
    page.open(account());
    expect(page.step()).toBe('mappings');
    page.step.set('review');
    api['activate'].mockReturnValue(
      throwError(() => ({ code: 'SETUP_INCOMPLETE', missing: ['paymentTypeId', 'mappings'] })),
    );
    page.activate();
    expect(page.step()).toBe('mappings');
    expect(page.error()).toContain('راه‌اندازی کامل نیست');
  });
  it('guards unsaved mapping and settings drafts, including browser unload', async () => {
    const page = setup().componentInstance;
    page.mappingDirty.set(true);
    expect(
      await firstValueFrom(snappfoodUnsavedGuard(page, {} as never, {} as never, {} as never) as Observable<boolean>),
    ).toBe(false);
    page.back();
    expect(page.mappingDirty()).toBe(true);
    const event = { preventDefault: jest.fn(), returnValue: undefined };
    page.beforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).toHaveBeenCalled();
    page.mappingDirty.set(false);
    page.settingsDirty.set(true);
    expect(await firstValueFrom(page.canLeave())).toBe(false);
    confirm.mockReturnValue({ afterClosed: () => of('confirmed') });
    page.back();
    expect(page.settingsDirty()).toBe(false);
  });
  it('clears secrets on cancellation, store switch, pagehide and destroy', () => {
    const fixture = setup();
    const page = fixture.componentInstance;
    page.password = 'test-only';
    page.restartLogin();
    expect(page.password).toBe('');
    page.password = 'test-only';
    store.next({ id: 2 });
    expect(page.password).toBe('');
    expect(page.screen()).toBe('list');
    page.password = 'test-only';
    page.pageHide();
    expect(page.password).toBe('');
    page.password = 'test-only';
    fixture.destroy();
    expect(page.password).toBe('');
  });
  it('cancels an old-store request so its result cannot replace new-store data', () => {
    const pending = new Subject<unknown>();
    api['accounts'].mockReturnValueOnce(pending);
    const page = setup().componentInstance;
    api['accounts'].mockReturnValue(of({ configured: true, accounts: [] }));
    store.next({ id: 2 });
    pending.next({ configured: true, accounts: [account()] });
    expect(page.accounts()).toEqual([]);
    expect(page.busy()).toBe(false);
  });
  it('rejects dates outside the allowed interval and never patches importFrom after setup', () => {
    const page = setup().componentInstance;
    page.open(account());
    page.paymentTypeId = 1;
    page.inventoryMode = 'apply';
    page.importFrom = localDateTime(new Date(Date.now() - 31 * 86400000));
    page.saveSettings();
    expect(api['update']).not.toHaveBeenCalled();
    const active = { ...account(), state: 'active' as const };
    page.open(active);
    page.paymentTypeId = 1;
    page.inventoryMode = 'skip';
    api['update'].mockReturnValue(of({ account: active }));
    page.saveSettings();
    expect(api['update'].mock.calls[0][1]).not.toHaveProperty('importFrom');
  });
  it('confirms disconnect and preserves the returned account and mappings access', () => {
    const page = setup().componentInstance;
    page.open({ ...account(), state: 'active' });
    page.disconnect();
    expect(api['disconnect']).not.toHaveBeenCalled();
    confirm.mockReturnValue({ afterClosed: () => of('confirmed') });
    api['disconnect'].mockReturnValue(of({ account: { ...account(), state: 'disconnected' } }));
    page.disconnect();
    expect(confirm.mock.calls.at(-1)?.[0].message).toContain('فروش‌های قبلی باقی');
    expect(page.account()?.state).toBe('disconnected');
  });
  it('waits for the app dialog and ignores a stale confirmation after switching stores', () => {
    const closed = new Subject<string>();
    confirm.mockReturnValue({ afterClosed: () => closed });
    const page = setup().componentInstance;
    page.open(account());
    page.settingsDirty.set(true);
    page.back();
    expect(page.screen()).toBe('wizard');
    closed.next('cancelled');
    expect(page.settingsDirty()).toBe(true);
    page.back();
    store.next({ id: 2 });
    page.add();
    closed.next('confirmed');
    expect(page.screen()).toBe('wizard');
  });
  it.each([
    ['setup', 0, 1],
    ['setup', 2, 0],
    ['active', 0, 0],
    ['disconnected', 0, 0],
  ] as const)('refreshes the initial catalog only for empty setup (%s, %s)', (state, products, calls) => {
    const fixture = setup();
    const page = fixture.componentInstance;
    page.open({ ...account(), state, counts: { products, unmapped: products, failedOrders: 0 } });
    if (state !== 'setup') page.showMappings();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(api['refresh']).toHaveBeenCalledTimes(calls);
  });
  it('distinguishes first connection from another store and shows the interval once after activation', () => {
    const fixture = setup();
    const page = fixture.componentInstance;
    page.accounts.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('اتصال فروشگاه اسنپ‌فود');
    expect(fixture.nativeElement.textContent).not.toContain('افزودن فروشگاه دیگر');
    page.accounts.set([account()]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('افزودن فروشگاه دیگر');
    page.open(account());
    api['activate'].mockReturnValue(of({ account: { ...account(), state: 'active' } }));
    page.activate();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.match(/۳۰ دقیقه/g)).toHaveLength(1);
  });
  it('puts failed orders before settings and formats their identifiers and dates in Persian', () => {
    const fixture = setup();
    api['failedOrders'].mockReturnValue(
      of({
        items: [
          {
            id: 1,
            orderCode: 'SF-123',
            orderedAt: '2026-12-26T10:00:00Z',
            code: 'VALIDATION_ERROR',
            message: 'raw-upstream',
            unmappedItems: [],
            attempts: 12,
            lastAttemptAt: null,
          },
        ],
      }),
    );
    fixture.componentInstance.open({ ...account(), state: 'active' });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text.indexOf('سفارش‌های ناموفق')).toBeLessThan(text.indexOf('تنظیمات دریافت سفارش'));
    expect(text).toContain('SF-۱۲۳');
    expect(text).toContain('۱۲ تلاش');
    expect(text).not.toContain('raw-upstream');
    expect(fixture.nativeElement.querySelector('.sf-order').textContent).not.toMatch(/[0-9]/);
  });
  it('preserves local time when changing the Jalali date and sends UTC with Persian time input', () => {
    const fixture = setup();
    const page = fixture.componentInstance;
    page.open(account());
    page.goStep('settings');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('mat-datepicker')).toBeTruthy();
    const selected = new Date(Date.now() - 7 * 86400000);
    page.setImportDate(selected);
    page.setImportTime('۱۲:۳۴');
    expect(page.importFrom).toBe(localDateTime(selected).slice(0, 10) + 'T12:34');
    expect(page.date(page.importFrom)).not.toMatch(/[0-9]/);
    page.paymentTypeId = 7;
    page.inventoryMode = 'skip';
    api['update'].mockReturnValue(of({ account: account() }));
    const expected = new Date(page.importFrom).toISOString();
    page.saveSettings();
    expect(api['update'].mock.calls[0][1].importFrom).toBe(expected);
  });
  it('links the amber count to the failed list and shows the red line only for a failed sync', () => {
    const active = {
      ...account(),
      state: 'active' as const,
      counts: { failedOrders: 4, products: 2, unmapped: 0 },
      lastError: { code: 'INVALID_CREDENTIALS', message: 'raw-upstream', at: '2026-12-30T09:00:00Z' },
    };
    api['accounts'].mockReturnValue(of({ configured: true, accounts: [active] }));
    const fixture = setup();
    expect(fixture.nativeElement.querySelector('.sf-error')).toBeNull();
    const scroll = jest.fn();
    const originalScroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      const link = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('۴ سفارش در میرزا ثبت نشده'),
      );
      link!.click();
      TestBed.tick();
      expect(document.activeElement?.getAttribute('aria-label')).toBe('سفارش‌های ناموفق');
      expect(scroll).toHaveBeenCalled();
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScroll;
    }
    fixture.componentInstance.account.set({ ...active, lastError: { ...active.lastError, code: 'SYNC_FAILED' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sf-error').textContent.trim()).toBe(
      'آخرین دریافت سفارش‌ها ناموفق بود (۹ دی، ساعت ۱۲:۳۰). دوباره تلاش کنید.',
    );
    expect(fixture.nativeElement.textContent).not.toContain('raw-upstream');
  });

  it('shows retry only for stored snapshots and opens the order day even if the last attempt was later', () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-30T09:00:00Z'));
    const order = {
      id: 7,
      orderCode: 'SF-7',
      reason: 'MIRZA_UNREACHABLE' as const,
      canRetry: false,
      code: 'UNKNOWN',
      message: 'raw-upstream',
      orderedAt: '2026-12-28T20:31:00Z',
      lastAttemptAt: '2026-12-30T09:00:00Z',
      attempts: 0,
      unmappedItems: [],
    };
    const fixture = setup();
    const page = fixture.componentInstance;
    page.open({ ...account(), state: 'active' });
    page.orders.set([order]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('۹ دی، ساعت ۱۲:۳۰: ارتباط با میرزا قطع شد و سفارش ثبت نشد.');
    expect(text).toContain('جزئیات این سفارش ذخیره نشده');
    expect(text).not.toContain('تلاش دوباره');
    expect(text).not.toContain('۰ تلاش');
    const button = fixture.nativeElement.querySelector('.sf-order button');
    expect(button.textContent.trim()).toBe('دریافت دوباره‌ی سفارش‌های ۸ دی');
    const open = jest.spyOn(page, 'openResync').mockImplementation();
    button.click();
    expect(open).toHaveBeenCalledWith(page.account(), order.orderedAt, false);
    page.orders.set([order, { ...order, id: 8, reason: undefined, canRetry: undefined }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('تلاش دوباره برای همه');
    const oldRow = fixture.nativeElement.querySelectorAll('.sf-order')[1];
    expect(oldRow.textContent).toContain('دلیل دقیق آن مشخص نیست.');
    expect(oldRow.querySelector('button').textContent.trim()).toBe('تلاش دوباره');
    expect(oldRow.textContent).not.toContain('raw-upstream');
  });

  it('suggests the Tehran failure day up to 120 days back and submits the edited date', () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-04-29T10:00:00Z'));
    const fixture = setup();
    const page = fixture.componentInstance;
    page.open({ ...account(), state: 'active' });
    const order = {
      id: 1,
      orderCode: 'SF-1',
      orderedAt: null,
      lastAttemptAt: '2026-12-29T20:30:01Z',
      canRetry: false,
      attempts: 1,
      unmappedItems: [],
      code: 'UNKNOWN',
      message: '',
    };
    page.orders.set([order, { ...order, id: 2, lastAttemptAt: '2026-12-29T20:29:59Z' }]);
    fixture.detectChanges();
    const [eligible, expired] = fixture.nativeElement.querySelectorAll('.sf-order');
    expect(expired.querySelector('button')).toBeNull();
    expect(expired.textContent).toContain('این سفارش قدیمی‌تر از ۱۲۰ روز است و دوباره دریافت نمی‌شود.');
    const button = eligible.querySelector('button');
    expect(button.textContent.trim()).toBe('دریافت دوباره‌ی سفارش‌های ۹ دی');
    button.click();
    TestBed.tick();
    const dialog = TestBed.inject(MatDialog).openDialogs[0].componentInstance as SnappfoodResyncDialogComponent;
    expect(dialog.selected()).toEqual(new Date(2026, 11, 30));
    expect(dialog.valid()).toBe(true);
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      'روز از زمان خطا حدس زده شده؛ اگر سفارش مال روز دیگری است تاریخ را عوض کنید.',
    );
    dialog.selected.set(new Date(2026, 11, 31));
    api['resyncDay'].mockReturnValue(of({ status: 'running' }));
    dialog.submit();
    expect(api['resyncDay']).toHaveBeenCalledWith('account-1', '2026-12-31');
  });

  it('sends a chosen calendar day once, shows progress and counts, and refreshes both views', () => {
    const request = new Subject<unknown>();
    api['resyncDay'].mockReturnValue(request);
    const fixture = setup();
    const page = fixture.componentInstance;
    page.openResync({ ...account(), state: 'active' });
    TestBed.tick();
    const ref = TestBed.inject(MatDialog).openDialogs[0];
    const dialog = ref.componentInstance as SnappfoodResyncDialogComponent;
    const content = document.querySelector('mat-dialog-container')!;
    expect(content.textContent).toContain('سفارش‌هایی که قبلاً ثبت شده‌اند تکراری نمی‌شوند.');
    expect(content.querySelector('mat-datepicker')).toBeTruthy();
    const date = new Date(dialog.max.getFullYear(), dialog.max.getMonth(), dialog.max.getDate() - 1);
    dialog.selected.set(date);
    dialog.submit();
    dialog.submit();
    TestBed.tick();
    expect(content.textContent).toContain('تا یک دقیقه');
    expect(ref.disableClose).toBe(true);
    expect(api['resyncDay']).toHaveBeenCalledTimes(1);
    expect(api['resyncDay']).toHaveBeenCalledWith('account-1', localDateTime(date).slice(0, 10));
    request.next({ status: 'done', fetched: 20, imported: 12, alreadyImported: 5, failed: 3 });
    request.complete();
    TestBed.tick();
    expect(content.textContent).toContain('۱۲ سفارش در میرزا ثبت شد.');
    expect(content.textContent).toContain('۵ سفارش قبلاً ثبت شده بود.');
    expect(content.textContent).toContain('ثبت ۳ سفارش ناموفق بود.');
    expect(content.textContent).not.toContain('در حال دریافت');
    expect(api['accounts']).toHaveBeenCalledTimes(2);
    expect(api['failedOrders']).toHaveBeenCalledTimes(2);
    dialog.submit();
    expect(api['resyncDay']).toHaveBeenCalledTimes(1);
  });

  it('accepts today and 120 days ago, reports busy, and distinguishes a background run', () => {
    const fixture = setup();
    fixture.componentInstance.openResync({ ...account(), state: 'active' });
    const ref = TestBed.inject(MatDialog).openDialogs[0];
    const dialog = ref.componentInstance as SnappfoodResyncDialogComponent;
    for (const offset of [-121, 1]) {
      dialog.selected.set(new Date(dialog.max.getFullYear(), dialog.max.getMonth(), dialog.max.getDate() + offset));
      dialog.submit();
    }
    expect(api['resyncDay']).not.toHaveBeenCalled();
    dialog.selected.set(dialog.min);
    api['resyncDay'].mockReturnValueOnce(throwError(() => ({ code: 'ACCOUNT_BUSY' })));
    dialog.submit();
    TestBed.tick();
    const content = document.querySelector('mat-dialog-container')!;
    expect(content.textContent).toContain('همین الان یک دریافت در حال انجام است');
    expect(dialog.busy()).toBe(false);
    dialog.selected.set(dialog.max);
    api['resyncDay'].mockReturnValue(of({ status: 'running' }));
    dialog.submit();
    TestBed.tick();
    expect(content.textContent).toContain('دریافت ادامه دارد؛ چند دقیقه‌ی دیگر صفحه را تازه کنید.');
    expect(content.textContent).not.toContain('سفارش در میرزا ثبت شد');
    expect(api['resyncDay']).toHaveBeenCalledTimes(2);
  });
});

describe('setup decisions', () => {
  it('orders the resumable steps', () => {
    const item = account();
    item.credentialsValid = false;
    expect(firstOpenStep(item)).toBe('login');
    item.credentialsValid = true;
    expect(firstOpenStep(item)).toBe('mappings');
    item.counts.unmapped = 0;
    expect(firstOpenStep(item)).toBe('settings');
    item.settings.paymentTypeId = 1;
    item.settings.inventoryMode = 'skip';
    expect(firstOpenStep(item)).toBe('review');
    expect(missingStep(['catalog'])).toBe('mappings');
    expect(missingStep(['userId'])).toBe('settings');
  });
  it('validates the inclusive 30-day boundary and rejects future/invalid values', () => {
    const now = Date.now();
    expect(validImportDate(new Date(now - 30 * 86400000).toISOString(), now)).toBe(true);
    expect(validImportDate(new Date(now + 1).toISOString(), now)).toBe(false);
    expect(validImportDate('invalid', now)).toBe(false);
  });
});
