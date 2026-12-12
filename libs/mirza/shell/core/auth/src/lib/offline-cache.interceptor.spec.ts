import { TestBed } from '@angular/core/testing';
import { HttpContext, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { OfflineStorageService, POS_OFFLINE_READ, StoreService } from '@msk/mirza/shell/core/store';
import { AuthService } from './auth.service';
import { offlineCacheInterceptor } from './offline-cache.interceptor';

describe('POS cache', () => {
  const networkError = new HttpErrorResponse({ status: 0 });
  const store = { currentStore: { id: 1 } };
  const auth = { offlineScope: 'api:17' };
  const storage = { get: jest.fn(), put: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    store.currentStore = { id: 1 };
    auth.offlineScope = 'api:17';
    storage.put.mockResolvedValue(undefined);
    storage.get.mockResolvedValue({ products: [{ id: 1 }] });
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: StoreService, useValue: store },
        { provide: OfflineStorageService, useValue: storage },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'https://api.test' } },
      ],
    });
  });

  function read(path = '/product/catalog', error: HttpErrorResponse | null = networkError) {
    return firstValueFrom(
      TestBed.runInInjectionContext(() =>
        offlineCacheInterceptor(
          new HttpRequest('GET', 'https://api.test' + path, { context: new HttpContext().set(POS_OFFLINE_READ, true) }),
          () => (error ? throwError(() => error) : of(new HttpResponse({ body: { products: [] } }))),
        ),
      ),
    );
  }

  it('prefers the network and saves its response', async () => {
    const response = await read('/product/catalog', null);
    expect((response as HttpResponse<unknown>).body).toEqual({ products: [] });
    expect(storage.put).toHaveBeenCalled();
    expect(storage.get).not.toHaveBeenCalled();
  });

  it('falls back to the cached response on transport failures', async () => {
    expect(((await read()) as HttpResponse<unknown>).body).toEqual({ products: [{ id: 1 }] });
  });

  it('uses different keys for different stores and users', async () => {
    await read();
    store.currentStore.id = 2;
    await read();
    auth.offlineScope = 'api:18';
    await read();
    const keys = storage.get.mock.calls.map(([key]) => key);
    expect(new Set(keys).size).toBe(3);
  });

  it('does not fall back on authorization/validation errors', async () => {
    const forbidden = new HttpErrorResponse({ status: 403 });
    await expect(read('/product/catalog', forbidden)).rejects.toBe(forbidden);
    expect(storage.get).not.toHaveBeenCalled();
  });

  it('does not provide cached payment management data without the POS context', async () => {
    const result = TestBed.runInInjectionContext(() =>
      offlineCacheInterceptor(new HttpRequest('GET', 'https://api.test/payment-types'), () =>
        throwError(() => networkError),
      ),
    );
    await expect(firstValueFrom(result)).rejects.toBe(networkError);
    expect(storage.get).not.toHaveBeenCalled();
  });

  it('never caches reports', async () => {
    await expect(read('/reports')).rejects.toBe(networkError);
    expect(storage.get).not.toHaveBeenCalled();
  });
});
