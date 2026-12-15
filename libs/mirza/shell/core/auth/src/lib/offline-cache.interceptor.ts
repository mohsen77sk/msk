import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, mergeMap, of, throwError, timeout } from 'rxjs';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { OfflineStorageService, POS_OFFLINE_READ, StoreService, isOfflineError } from '@msk/mirza/shell/core/store';
import { AuthService } from './auth.service';

// Only bootstrap data and the small POS catalog. Never cache reports or writes.
const CACHE_PATHS = new Set([
  '/auth/me',
  '/store',
  '/store-member/me',
  '/product/catalog',
  '/payment-types',
  '/quick-note',
]);

export const offlineCacheInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(MSK_APP_CONFIG).apiEndpoint;
  const auth = inject(AuthService);
  const store = inject(StoreService);
  const scope = auth.offlineScope;
  const path = req.url.startsWith(api) ? req.url.slice(api.length) : '';
  const bootstrap = ['/auth/me', '/store', '/store-member/me'].includes(path);
  if (req.method !== 'GET' || !scope || !CACHE_PATHS.has(path) || (!bootstrap && !req.context.get(POS_OFFLINE_READ)))
    return next(req);
  const storage = inject(OfflineStorageService);
  const storeId = path === '/auth/me' || path === '/store' ? 0 : store.currentStore?.id;
  if (storeId === undefined) return next(req);
  const key = `cache:${scope}:${storeId}:${req.urlWithParams}`;
  const cached = (error: unknown) =>
    from(storage.get<unknown>(key)).pipe(
      mergeMap((body) => (body === undefined ? throwError(() => error) : of(new HttpResponse({ body })))),
    );
  return next(req).pipe(
    timeout(10000),
    mergeMap((event) => {
      if (!(event instanceof HttpResponse)) return of(event);
      // Cache failure must not turn a successful read into a failed API request.
      return from(storage.put(key, event.body).catch(() => undefined)).pipe(mergeMap(() => of(event)));
    }),
    catchError((error) => (isOfflineError(error) ? cached(error) : throwError(() => error))),
  );
};
