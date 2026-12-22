import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { BillingService } from './billing.service';
import { StoreService } from './store.service';

describe('BillingService store isolation', () => {
  let service: BillingService;
  let http: HttpTestingController;
  const stores = { currentStore: { id: 1 } };
  beforeEach(() => {
    stores.currentStore = { id: 1 };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: StoreService, useValue: stores },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: '/api' } },
      ],
    });
    service = TestBed.inject(BillingService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('does not display a stale response after changing stores', () => {
    service.load().subscribe();
    stores.currentStore = { id: 2 };
    http.expectOne('/api/billing/status').flush({ state: 'expired', daysLeft: -10 });
    expect(service.status()).toBeNull();
    service.load().subscribe();
    http.expectOne('/api/billing/status').flush({ state: 'active', daysLeft: 20 });
    expect(service.status()?.state).toBe('active');
  });
  it('uses the explicit admin store id and preserves a cleared end date', () => {
    service.adminStores().subscribe();
    http.expectOne('/api/billing/admin/stores').flush([]);
    service.updateSubscription(42, { plan: 'complimentary', endsAt: null }).subscribe();
    const req = http.expectOne('/api/billing/admin/stores/42');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ plan: 'complimentary', endsAt: null });
    req.flush({ id: 42, plan: 'complimentary', endsAt: null });
  });
  it('only sends the selected plan, never a client price', () => {
    service.checkout('yearly').subscribe();
    const req = http.expectOne('/api/billing/checkout');
    expect(req.request.body).toEqual({ plan: 'yearly' });
    req.flush({ paymentUrl: 'https://sandbox.zarinpal.com/pg/StartPay/test' });
  });
});
