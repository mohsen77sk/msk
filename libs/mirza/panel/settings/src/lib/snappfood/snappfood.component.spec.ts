import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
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
  it('renders safe Persian errors without server messages', () => {
    api['accounts'].mockReturnValue(
      of({
        configured: true,
        accounts: [{ ...account(), lastError: { code: 'INVALID_CREDENTIALS', message: 'raw-upstream', at: '' } }],
      }),
    );
    const fixture = setup();
    expect(fixture.nativeElement.textContent).toContain('شماره موبایل یا رمز عبور درست نیست');
    expect(fixture.nativeElement.textContent).not.toContain('raw-upstream');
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
