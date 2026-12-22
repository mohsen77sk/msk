import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, NavigationEnd } from '@angular/router';
import { BillingService } from '@msk/mirza/shell/core/store';
import { UserService } from '@msk/mirza/shell/core/user';
import { BehaviorSubject, Subject } from 'rxjs';
import { SubscriptionReportAccessService } from './subscription-report-access.service';

describe('expired report pages', () => {
  it('blocks analytics only, permits super admins and reacts to renewal/store changes', () => {
    const status = signal<{ state: string } | null>(null);
    const user = new BehaviorSubject({ isSuperAdmin: false });
    const events = new Subject<NavigationEnd>();
    const router = { url: '/panel/dashboard', events, getCurrentNavigation: () => null };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Router, useValue: router },
        { provide: BillingService, useValue: { status } },
        { provide: UserService, useValue: { user$: user } },
      ],
    });
    const service = TestBed.inject(SubscriptionReportAccessService);
    expect(service.pending()).toBe(true);
    expect(service.blocked()).toBe(false);
    status.set({ state: 'expired' });
    expect(service.pending()).toBe(false);
    expect(service.blocked()).toBe(true);
    user.next({ isSuperAdmin: true });
    expect(service.blocked()).toBe(false);
    user.next({ isSuperAdmin: false });
    status.set({ state: 'complimentary' });
    expect(service.blocked()).toBe(false);
    status.set({ state: 'grace' });
    expect(service.blocked()).toBe(false);
    status.set({ state: 'expired' });
    for (const path of ['sales', 'purchases', 'expenses', 'reports']) {
      router.url = `/panel/${path}`;
      events.next(new NavigationEnd(1, router.url, router.url));
      expect(service.blocked()).toBe(true);
    }
    router.url = '/panel/settings/subscription';
    events.next(new NavigationEnd(2, router.url, router.url));
    expect(service.blocked()).toBe(false);
  });
});
