import { signal } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BillingService, BillingStatus, StoreService } from '@msk/mirza/shell/core/store';
import { BehaviorSubject, of } from 'rxjs';
import { SubscriptionBannerComponent } from './subscription-banner.component';

describe('subscription banner', () => {
  const billing = { status: signal<BillingStatus | null>(null), load: jest.fn(() => of(null)) };
  let store: BehaviorSubject<{ id: number } | null>;
  beforeEach(() => {
    store = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    billing.status.set(null);
    billing.load.mockClear();
    TestBed.configureTestingModule({
      imports: [SubscriptionBannerComponent],
      providers: [
        provideRouter([]),
        { provide: BillingService, useValue: billing },
        { provide: StoreService, useValue: { currentStore$: store } },
      ],
    });
  });
  it.each([
    ['trial', 7, 'روز از اشتراک باقی مانده', 'bg-amber-100'],
    ['active', 1, 'روز از اشتراک باقی مانده', 'bg-amber-100'],
    ['grace', -2, 'مهلت تمدید', 'bg-red-100'],
    ['expired', -10, 'ثبت فروش', 'bg-red-100'],
  ])(
    'renders %s',
    fakeAsync((state: string, daysLeft: number, text: string, color: string) => {
      jest.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/pos');
      const fixture = TestBed.createComponent(SubscriptionBannerComponent);
      tick(1);
      billing.status.set({ state, daysLeft } as BillingStatus);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(text);
      expect(fixture.nativeElement.querySelector('[role=status]').classList.contains(color)).toBe(true);
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/panel/settings/subscription');
      fixture.destroy();
    }),
  );
  it('does not show a banner for unlimited complimentary stores', fakeAsync(() => {
    jest.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/pos');
    const fixture = TestBed.createComponent(SubscriptionBannerComponent);
    tick(1);
    billing.status.set({ state: 'complimentary', daysLeft: null, endsAt: null } as BillingStatus);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeNull();
    fixture.destroy();
  }));
  it('clears the banner on store changes and does not fetch on public routes', fakeAsync(() => {
    jest.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/sign-in');
    const fixture = TestBed.createComponent(SubscriptionBannerComponent);
    tick(1);
    expect(billing.load).not.toHaveBeenCalled();
    billing.status.set({ state: 'expired', daysLeft: -10 } as BillingStatus);
    store.next({ id: 2 });
    expect(billing.status()).toBeNull();
    fixture.destroy();
  }));
});
