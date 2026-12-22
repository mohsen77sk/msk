import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BillingService, BillingStatus, StoreService } from '@msk/mirza/shell/core/store';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { SubscriptionCardComponent } from './subscription-card.component';

describe('subscription settings card', () => {
  const trial: BillingStatus = { state: 'trial', plan: null, daysLeft: 7, endsAt: '2026-12-29T10:00:00Z', plans: [] };
  let stores: BehaviorSubject<{ id: number }>;
  let load: jest.Mock;

  beforeEach(() => {
    stores = new BehaviorSubject({ id: 1 });
    load = jest.fn(() => of(trial));
    TestBed.configureTestingModule({
      imports: [SubscriptionCardComponent],
      providers: [
        provideRouter([]),
        { provide: StoreService, useValue: { currentStore$: stores } },
        { provide: BillingService, useValue: { load } },
      ],
    });
  });

  it.each([
    [trial, 'دوره‌ی آزمایشی — ۷ روز مانده'],
    [{ ...trial, state: 'active', plan: 'monthly' }, 'ماهانه — فعال تا ۸ دی ۱۴۰۵'],
    [{ ...trial, state: 'active', plan: 'yearly' }, 'سالانه — فعال تا ۸ دی ۱۴۰۵'],
    [{ ...trial, state: 'complimentary', endsAt: null, daysLeft: null }, 'پلن رایگان ویژه'],
    [{ ...trial, state: 'grace' }, 'مهلت تمدید — پایان اشتراک: ۸ دی ۱۴۰۵'],
    [{ ...trial, state: 'expired' }, 'منقضی شده'],
  ])('renders %j with Persian status and a management link', (status, expected) => {
    load.mockReturnValue(of(status));
    const fixture = TestBed.createComponent(SubscriptionCardComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.replace(/\s+/g, ' ').trim()).toContain(expected);
    expect(fixture.nativeElement.querySelector('[data-state]').getAttribute('data-state')).toBe(status.state);
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/panel/settings/subscription');
    expect(fixture.nativeElement.textContent).not.toMatch(/[0-9]/);
  });

  it('keeps the link on failure and recovers after a store change', () => {
    load.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(SubscriptionCardComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('دریافت وضعیت اشتراک ممکن نشد.');
    expect(fixture.nativeElement.querySelector('a').textContent).toContain('مدیریت اشتراک');
    stores.next({ id: 2 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('۷ روز مانده');
  });

  it('clears stale status while changing stores and ignores cancelled responses', () => {
    const oldRequest = new Subject<BillingStatus>();
    const newRequest = new Subject<BillingStatus>();
    const fixture = TestBed.createComponent(SubscriptionCardComponent);
    fixture.detectChanges();
    load.mockReturnValueOnce(oldRequest).mockReturnValueOnce(newRequest);
    stores.next({ id: 2 });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-state]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('در حال دریافت');
    stores.next({ id: 3 });
    newRequest.next({ ...trial, state: 'complimentary' });
    oldRequest.next({ ...trial, state: 'expired' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-state]').getAttribute('data-state')).toBe('complimentary');
  });
});
