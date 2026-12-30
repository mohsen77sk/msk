import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { StoreService } from '@msk/mirza/shell/core/store';
import { SnappfoodService } from './snappfood.service';

describe('Snappfood contract client', () => {
  let api: SnappfoodService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: StoreService, useValue: { currentStore: { id: 42 } } },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: '/api' } },
      ],
    });
    api = TestBed.inject(SnappfoodService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('sends panel credentials with optional vendor but no userId/storeId', () => {
    api.connect('09123456789', 'test-only', 'v1').subscribe();
    const request = http.expectOne('/api/snappfood/accounts');
    expect(Object.keys(request.request.body).sort()).toEqual(['password', 'username', 'vendorId']);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Store-Id')).toBe('42');
    request.flush({ status: 'choose_vendor', vendors: [] });
  });
  it('strips raw HTTP errors and exposes only known codes and missing steps', () => {
    let result: unknown;
    api.credentials('a1', 'test-only').subscribe({ error: (error) => (result = error) });
    const request = http.expectOne('/api/snappfood/accounts/a1/credentials');
    request.flush(
      { code: 'INVALID_CREDENTIALS', message: 'untrusted-upstream', debug: 'untrusted' },
      { status: 422, statusText: 'Invalid' },
    );
    expect(result).toEqual({ code: 'INVALID_CREDENTIALS', missing: [] });
  });
  it('uses contract paths, methods and retry payloads', () => {
    const changes = jest.fn();
    api.changes$.subscribe(changes);
    api.saveMappings('a/1', [{ externalVariationId: 'v', mirzaProductId: null }]).subscribe();
    const save = http.expectOne('/api/snappfood/accounts/a%2F1/mappings');
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ items: [{ externalVariationId: 'v', mirzaProductId: null }] });
    save.flush({ updated: 1 });
    api.retry('a1', [3]).subscribe();
    const retry = http.expectOne('/api/snappfood/accounts/a1/failed-orders/retry');
    expect(retry.request.body).toEqual({ ids: [3] });
    retry.flush({});
    api.retry('a1').subscribe();
    const all = http.expectOne('/api/snappfood/accounts/a1/failed-orders/retry');
    expect(all.request.body).toEqual({});
    all.flush({});
    api.disconnect('a1').subscribe();
    const disconnect = http.expectOne('/api/snappfood/accounts/a1');
    expect(disconnect.request.method).toBe('DELETE');
    disconnect.flush({});
    expect(changes).toHaveBeenCalledTimes(4);
  });
  it('posts only the Gregorian day and treats a missing resync route as an unavailable connector', () => {
    const error = jest.fn();
    api.resyncDay('a/1', '2026-12-30').subscribe({ error });
    const request = http.expectOne('/api/snappfood/accounts/a%2F1/resync-day');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ date: '2026-12-30' });
    expect(request.request.headers.get('Store-Id')).toBe('42');
    request.flush('Unknown route', { status: 404, statusText: 'Not Found' });
    expect(error).toHaveBeenCalledWith({ code: 'CONNECTOR_UNAVAILABLE', missing: [] });
  });

  it('searches store-scoped product and payment lookups with existing paging syntax', () => {
    api.lookup('product', 'قهوه', 2).subscribe();
    const lookup = http.expectOne((request) => request.url === '/api/product');
    expect(lookup.request.params.get('search')).toBe('قهوه');
    expect(lookup.request.params.get('take')).toBe('30');
    expect(lookup.request.params.get('page')).toBe('2');
    lookup.flush({ items: [], total: 0 });
  });
});
