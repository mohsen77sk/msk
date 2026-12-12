import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { AuthService } from '@msk/mirza/shell/core/auth';
import { OfflineStorageService, Store, StoreService, isOfflineError } from '@msk/mirza/shell/core/store';
import { ICreateSale, SaleInvoice, SalesService } from '@msk/mirza/panel/sales';

export interface PosOutboxEntry {
  id: string;
  storeId: number;
  scope: string;
  payload: ICreateSale;
  receipt: SaleInvoice;
  store: Store;
  createdAt: string;
  state: 'pending' | 'failed';
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class PosOfflineService {
  private _storage = inject(OfflineStorageService);
  private _sales = inject(SalesService);
  private _stores = inject(StoreService);
  private _auth = inject(AuthService);
  private _busy = false;
  readonly online = signal(navigator.onLine);
  readonly entries = signal<PosOutboxEntry[]>([]);
  readonly error = signal('');

  constructor() {
    const online = () => {
      this.online.set(true);
      this.runSync();
    };
    const offline = () => this.online.set(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    const timer = window.setInterval(() => {
      // Also discover entries made in another tab.
      this.runSync();
    }, 30000);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.clearInterval(timer);
    });
    this.runSync();
  }

  private _context(): { scope: string; store: Store; prefix: string } {
    const scope = this._auth.offlineScope;
    const store = this._stores.currentStore;
    if (!scope || !store) throw new Error('فروشگاه یا نشست کاربری در دسترس نیست');
    return { scope, store, prefix: `outbox:${scope}:${store.id}:` };
  }

  async refresh(): Promise<void> {
    const { prefix } = this._context();
    const entries = await this._storage.list<PosOutboxEntry>(prefix);
    this.entries.set(entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
  }

  /** Durable before any request: reloading during a lost response remains safe. */
  async accept(payload: ICreateSale, receipt: SaleInvoice): Promise<SaleInvoice> {
    if (this._busy) throw new Error('ارسال فروش‌ها در حال انجام است؛ دوباره تلاش کنید');
    this._busy = true;
    try {
      const { scope, store, prefix } = this._context();
      const id = payload.clientRequestId ?? crypto.randomUUID();
      const createdAt = payload.clientCreatedAt ?? new Date().toISOString();
      const local = new SaleInvoice({ ...receipt, number: `آفلاین ${id.slice(0, 8)}`, saleDate: new Date(createdAt) });
      const entry: PosOutboxEntry = {
        id,
        storeId: store.id,
        scope,
        store,
        createdAt,
        receipt: local,
        state: 'pending',
        payload: { ...payload, clientRequestId: id, clientCreatedAt: createdAt },
      };
      const key = prefix + id;
      // A quota/IndexedDB failure rejects checkout; the cart must stay intact.
      await this._storage.put(key, entry);
      if (navigator.onLine) {
        let sale: SaleInvoice;
        try {
          sale = await this._send(entry);
          this.online.set(true);
        } catch (error) {
          if (!isOfflineError(error)) {
            await this._storage.remove(key);
            throw error;
          }
          this.online.set(false);
          await this.refresh().catch(() => undefined);
          return local;
        }
        // If cleanup fails, retry the SAME UUID later; the server already accepted it.
        await this._storage.remove(key).catch(() => this.error.set('پاک‌سازی صف انجام نشد؛ ارسال مجدد امن است'));
        await this.refresh().catch(() => undefined);
        return sale;
      }
      await this.refresh().catch(() => undefined);
      return local;
    } finally {
      this._busy = false;
    }
  }

  private _send(entry: PosOutboxEntry): Promise<SaleInvoice> {
    const { scope, store } = this._context();
    if (scope !== entry.scope || store.id !== entry.storeId) throw new Error('فروشگاه تغییر کرده است');
    return firstValueFrom(this._sales.createSale(entry.payload).pipe(timeout(15000)));
  }

  runSync(): void {
    void this.sync().catch(() => this.error.set('دسترسی به صف فروش‌ها ممکن نیست؛ حافظه مرورگر را بررسی کنید'));
  }

  async sync(): Promise<void> {
    if (this._busy || !this._auth.offlineScope || !this._stores.currentStore) return;
    this._busy = true;
    try {
      await this.refresh();
      if (!navigator.onLine) return;
      const { prefix } = this._context();
      for (const entry of this.entries()) {
        if (entry.state === 'failed') continue;
        try {
          await this._send(entry);
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
            const message = error.error?.message;
            await this._storage.put(prefix + entry.id, {
              ...entry,
              state: 'failed',
              error: Array.isArray(message) ? message.join('، ') : String(message || 'ارسال فروش ناموفق بود'),
            });
            continue;
          }
          if (isOfflineError(error)) this.online.set(false);
          break; // transport/server failure: leave pending for the next attempt
        }
        this.online.set(true);
        await this._storage.remove(prefix + entry.id);
      }
      await this.refresh();
    } finally {
      this._busy = false;
    }
  }

  async retry(id: string): Promise<void> {
    const { prefix } = this._context();
    const entry = await this._storage.get<PosOutboxEntry>(prefix + id);
    if (!entry || entry.state !== 'failed') return;
    await this._storage.put(prefix + id, { ...entry, state: 'pending', error: undefined });
    await this.sync();
  }

  async deleteFailed(id: string): Promise<void> {
    const { prefix } = this._context();
    const entry = await this._storage.get<PosOutboxEntry>(prefix + id);
    if (entry?.state !== 'failed') return;
    await this._storage.remove(prefix + id);
    await this.refresh();
  }
}
