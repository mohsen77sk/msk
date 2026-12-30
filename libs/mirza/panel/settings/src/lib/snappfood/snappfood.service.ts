import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { StoreService } from '@msk/mirza/shell/core/store';
import { catchError, Observable, Subject, tap, throwError } from 'rxjs';
import {
  AccountPatch,
  FailedOrder,
  LookupItem,
  MappingItem,
  MappingUpdate,
  ResyncDayResult,
  SnappfoodAccount,
  Vendor,
} from './snappfood.types';
import { safeError } from './snappfood.errors';

@Injectable({ providedIn: 'root' })
export class SnappfoodService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(MSK_APP_CONFIG).apiEndpoint;
  private readonly stores = inject(StoreService);
  private readonly changes = new Subject<void>();
  readonly changes$ = this.changes.asObservable();

  private headers(): Record<string, string> {
    // Pin the authenticated context before a possible token refresh/store switch.
    const id = this.stores.currentStore?.id;
    return id == null ? {} : { 'Store-Id': String(id) };
  }

  private request<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<T>(method, `${this.base}/snappfood/accounts${path}`, { body, headers: this.headers() })
      .pipe(
        tap(() => {
          if (method !== 'GET') this.changes.next();
        }),
        catchError((error) => {
          const safe = safeError(error);
          if (error.status === 404 && path.endsWith('/resync-day') && safe.code === 'UNKNOWN') {
            safe.code = 'CONNECTOR_UNAVAILABLE';
          }
          return throwError(() => safe);
        }),
      );
  }
  private path(id: string) {
    return `/${encodeURIComponent(id)}`;
  }
  accounts() {
    return this.request<{ configured: boolean; accounts: SnappfoodAccount[] }>('GET', '');
  }
  connect(username: string, password: string, vendorId?: string) {
    return this.request<
      { status: 'connected'; account: SnappfoodAccount } | { status: 'choose_vendor'; vendors: Vendor[] }
    >('POST', '', { username, password, ...(vendorId ? { vendorId } : {}) });
  }
  update(id: string, patch: AccountPatch) {
    return this.request<{ account: SnappfoodAccount }>('PATCH', this.path(id), patch);
  }
  credentials(id: string, password: string, username?: string) {
    return this.request<{ account: SnappfoodAccount }>('PUT', `${this.path(id)}/credentials`, {
      password,
      ...(username ? { username } : {}),
    });
  }
  activate(id: string) {
    return this.request<{ account: SnappfoodAccount }>('POST', `${this.path(id)}/activate`);
  }
  pause(id: string) {
    return this.request<{ account: SnappfoodAccount }>('POST', `${this.path(id)}/pause`);
  }
  disconnect(id: string) {
    return this.request<{ account: SnappfoodAccount }>('DELETE', this.path(id));
  }
  mappings(id: string) {
    return this.request<{ items: MappingItem[] }>('GET', `${this.path(id)}/mappings`);
  }
  saveMappings(id: string, items: MappingUpdate[]) {
    return this.request<{ updated: number }>('PUT', `${this.path(id)}/mappings`, { items });
  }
  createProducts(id: string, externalVariationIds: string[]) {
    return this.request<{
      created: { externalVariationId: string; productId: number }[];
      failed: { externalVariationId: string; message: string }[];
    }>('POST', `${this.path(id)}/mappings/create-products`, { externalVariationIds });
  }
  refresh(id: string) {
    return this.request<{ products: number; added: number; removed: number }>(
      'POST',
      `${this.path(id)}/catalog/refresh`,
    );
  }
  failedOrders(id: string) {
    return this.request<{ items: FailedOrder[] }>('GET', `${this.path(id)}/failed-orders?limit=50`);
  }
  retry(id: string, ids?: number[]) {
    return this.request<{ retried: number; succeeded: number; failed: number; skipped?: number }>(
      'POST',
      `${this.path(id)}/failed-orders/retry`,
      ids ? { ids } : {},
    );
  }
  resyncDay(id: string, date: string) {
    return this.request<ResyncDayResult>('POST', `${this.path(id)}/resync-day`, { date });
  }
  sync(id: string) {
    return this.request<{ started: boolean }>('POST', `${this.path(id)}/sync`);
  }
  lookup(kind: 'product' | 'payment-types', search: string, page: number) {
    return this.http
      .get<{ items: LookupItem[]; total: number }>(`${this.base}/${kind}`, {
        headers: this.headers(),
        params: { page, take: 30, orderProperty: 'name', order: 'ASC', search },
      })
      .pipe(catchError((error: unknown) => throwError(() => safeError(error))));
  }
  paymentType(id: number) {
    return this.http
      .get<LookupItem>(`${this.base}/payment-types/${id}`, { headers: this.headers() })
      .pipe(catchError((error: unknown) => throwError(() => safeError(error))));
  }
}
