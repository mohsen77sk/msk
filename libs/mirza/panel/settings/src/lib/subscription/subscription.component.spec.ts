import { TranslocoTestingModule } from '@jsverse/transloco';
import { UserService } from '@msk/mirza/shell/core/user';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { faIR } from 'date-fns-jalali/locale';
import { BillingService, BillingStatus, StoreAccessService, StoreService } from '@msk/mirza/shell/core/store';
import { BehaviorSubject, of } from 'rxjs';
import { SubscriptionComponent } from './subscription.component';

describe('subscription page', () => {
  const status: BillingStatus = {
    plan: null,
    state: 'trial',
    daysLeft: 4,
    endsAt: '2026-12-26',
    plans: [
      { id: 'monthly', months: 1, amountRial: 25_000_000 },
      { id: 'yearly', months: 12, amountRial: 100_000_000, compareAtRial: 120_000_000 },
    ],
  };
  const billing = {
    status: signal<BillingStatus | null>(null),
    load: jest.fn(),
    history: jest.fn(),
    checkout: jest.fn(),
  };
  const access = { can: jest.fn(), load: jest.fn(() => of({})) };
  async function setup(isResult = false, ref = '123') {
    await TestBed.configureTestingModule({
      imports: [
        SubscriptionComponent,
        TranslocoTestingModule.forRoot({
          langs: { fa: { messages: { adminTitle: 'پیام به مشتری‌ها' } } },
          translocoConfig: { availableLangs: ['fa'], defaultLang: 'fa' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: UserService, useValue: { user$: of({ isSuperAdmin: false }) } },
        { provide: BillingService, useValue: billing },
        { provide: StoreAccessService, useValue: access },
        { provide: StoreService, useValue: { currentStore: { id: 1 }, currentStore$: new BehaviorSubject({ id: 1 }) } },
        { provide: MAT_DATE_LOCALE, useValue: faIR },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { billingResult: isResult }, queryParamMap: convertToParamMap({ status: 'ok', ref }) },
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(SubscriptionComponent);
    fixture.detectChanges();
    return fixture;
  }
  beforeEach(() => {
    billing.status.set(null);
    billing.load.mockImplementation(() => {
      billing.status.set(status);
      return of(status);
    });
    billing.history.mockReturnValue(of([]));
    billing.checkout.mockReset();
    access.can.mockReturnValue(true);
  });
  it('renders API prices as toman and dates in the Persian calendar', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain((2_500_000).toLocaleString('fa-IR'));
    expect(fixture.nativeElement.textContent).toContain('تومان');
    expect(fixture.nativeElement.textContent).toContain('۱۴۰۵');
  });
  it('renders an optional comparison price above the current price in Persian toman', async () => {
    const fixture = await setup();
    const yearly = fixture.nativeElement.querySelector('.yearly');
    expect(yearly.querySelector('s').textContent).toBe('۱۲٬۰۰۰٬۰۰۰ تومان');
    expect(yearly.querySelector('.compare-at-price').nextElementSibling.textContent).toContain('۱۰٬۰۰۰٬۰۰۰');
    expect(fixture.nativeElement.querySelector('.plan-card:not(.yearly) s')).toBeNull();
    billing.status.set({
      ...status,
      plans: [{ id: 'monthly', months: 1, amountRial: 10_000_000, compareAtRial: 15_000_000 }],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('s').textContent).toBe('۱٬۵۰۰٬۰۰۰ تومان');
  });
  it('renders unlimited complimentary without expiry messaging', async () => {
    billing.load.mockImplementation(() => {
      const complimentary = {
        ...status,
        state: 'complimentary' as const,
        plan: 'complimentary' as const,
        endsAt: null,
        daysLeft: null,
      };
      billing.status.set(complimentary);
      return of(complimentary);
    });
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('بدون تاریخ پایان');
    expect(fixture.nativeElement.textContent).not.toContain('برای ثبت فروش');
    expect(fixture.nativeElement.querySelector('[data-state=complimentary]')).toBeTruthy();
  });
  it('uses natural Persian dates and emphasizes the yearly offer', async () => {
    const fixture = await setup();
    expect(fixture.componentInstance.date('2026-12-29T10:00:00Z')).toBe('۸ دی ۱۴۰۵');
    expect(fixture.nativeElement.querySelector('.yearly').textContent).toContain('۲ ماه رایگان');
    expect(fixture.nativeElement.textContent).not.toMatch(/[0-9]/);
  });
  it('denies checkout and hides private history without billing permission', async () => {
    access.can.mockReturnValue(false);
    billing.history.mockClear();
    const fixture = await setup();
    fixture.componentInstance.pay('monthly');
    expect(billing.checkout).not.toHaveBeenCalled();
    expect(billing.history).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('مالک یا مدیر');
  });
  it('does not trust a success query string without a paid history row', async () => {
    const fixture = await setup(true);
    expect(fixture.componentInstance.confirmed()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('پرداخت تأیید نشد');
  });
  it('shows the reference and refreshed end date for a confirmed payment', async () => {
    billing.history.mockReturnValue(
      of([{ id: 1, status: 'paid', refId: '123', createdAt: '2026-12-22', plan: 'monthly', amountRial: 25_000_000 }]),
    );
    const fixture = await setup(true);
    expect(fixture.componentInstance.confirmed()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('پرداخت با موفقیت انجام شد');
    expect(fixture.nativeElement.textContent).toContain('۱۲۳');
  });
});
