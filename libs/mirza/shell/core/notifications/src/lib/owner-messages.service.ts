import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { StoreService } from '@msk/mirza/shell/core/store';
import { Subject, catchError, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';
import { NotificationsService } from './notifications.service';
import {
  MessageAudience,
  MessageCampaign,
  MessageContent,
  MessagePage,
  MessageRule,
  MessageStore,
  OwnerMessage,
} from './owner-messages.types';

@Injectable({ providedIn: 'root' })
export class OwnerMessagesService {
  private readonly http = inject(HttpClient);
  private readonly stores = inject(StoreService);
  private readonly notifications = inject(NotificationsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly base = `${inject(MSK_APP_CONFIG).apiEndpoint}/owner-messages`;
  private readonly changes = new Subject<void>();
  readonly changes$ = this.changes.asObservable();
  readonly storeId$ = this.stores.currentStore$.pipe(
    map((s) => s?.id ?? null),
    distinctUntilChanged(),
  );
  readonly unread = signal(0);
  readonly unreadError = signal(false);
  constructor() {
    this.storeId$
      .pipe(
        tap(() => this.unread.set(0)),
        switchMap((storeId) =>
          storeId
            ? this.changes.pipe(
                startWith(undefined),
                switchMap(() =>
                  this.http
                    .get<{ count: number }>(`${this.base}/unread`, { headers: { 'store-id': String(storeId) } })
                    .pipe(
                      tap(() => this.unreadError.set(false)),
                      catchError(() => {
                        this.unreadError.set(true);
                        return of({ count: 0 });
                      }),
                    ),
                ),
              )
            : of({ count: 0 }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ count }) => this.unread.set(count));
    this.notifications.messages$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((n) => {
      if (n.storeId === this.stores.currentStore?.id) this.refresh();
    });
    this.notifications.connected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
  }
  refresh() {
    this.changes.next();
  }
  private headers(storeId = this.stores.currentStore?.id) {
    return { 'store-id': String(storeId ?? '') };
  }
  inbox(page = 1, storeId = this.stores.currentStore?.id) {
    return this.http.get<MessagePage<OwnerMessage>>(this.base, {
      params: { page, take: 20 },
      headers: this.headers(storeId),
    });
  }
  message(id: number) {
    return this.http.get<OwnerMessage>(`${this.base}/${id}`, { headers: this.headers() });
  }
  markRead(id?: number) {
    const storeId = this.stores.currentStore?.id;
    return this.http
      .post<{ count: number }>(
        `${this.base}/${id === undefined ? 'read-all' : `${id}/read`}`,
        {},
        { headers: this.headers(storeId) },
      )
      .pipe(
        tap(({ count }) => {
          if (storeId === this.stores.currentStore?.id) {
            this.unread.set(count);
            this.refresh();
          }
        }),
      );
  }
  adminStores() {
    return this.http.get<MessageStore[]>(`${this.base}/admin/stores`);
  }
  preview(audience: MessageAudience) {
    return this.http.post<{ count: number }>(`${this.base}/admin/preview`, audience);
  }
  send(payload: MessageAudience & MessageContent & { expectedCount: number }) {
    return this.http.post<MessageCampaign>(`${this.base}/admin/send`, payload);
  }
  rules() {
    return this.http.get<MessageRule[]>(`${this.base}/admin/rules`);
  }
  updateRule(rule: MessageRule) {
    const { enabled, title, body, link, delayHours, maxSends, minGapDays } = rule;
    return this.http.patch<MessageRule>(`${this.base}/admin/rules/${rule.key}`, {
      enabled,
      title,
      body,
      link: link || null,
      delayHours,
      maxSends,
      minGapDays,
    });
  }
  history(page = 1) {
    return this.http.get<MessagePage<MessageCampaign>>(`${this.base}/admin/history`, { params: { page, take: 20 } });
  }
}
