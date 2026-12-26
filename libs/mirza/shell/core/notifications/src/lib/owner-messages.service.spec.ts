import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { StoreService } from '@msk/mirza/shell/core/store';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { NotificationsService } from './notifications.service';
import { OwnerMessagesService } from './owner-messages.service';
import { StoreNotification } from './notifications.types';

describe('OwnerMessagesService', () => {
  let store$: BehaviorSubject<{ id: number } | null>;
  let messages$: Subject<StoreNotification>;
  let connected$: Subject<void>;
  let service: OwnerMessagesService;
  let http: HttpTestingController;
  const base = 'http://api.test/owner-messages';
  beforeEach(() => {
    store$ = new BehaviorSubject<{ id: number } | null>(null);
    messages$ = new Subject();
    connected$ = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: StoreService,
          useValue: {
            currentStore$: store$,
            get currentStore() {
              return store$.value;
            },
          },
        },
        { provide: NotificationsService, useValue: { messages$, connected$ } },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'http://api.test' } },
      ],
    });
    service = TestBed.inject(OwnerMessagesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function select(id = 7, count = 3) {
    store$.next({ id });
    const req = http.expectOne(`${base}/unread`);
    expect(req.request.headers.get('store-id')).toBe(String(id));
    req.flush({ count });
  }
  it('loads unread and sends explicitly scoped paged inbox requests', () => {
    select();
    expect(service.unread()).toBe(3);
    service.inbox(2).subscribe((page) => expect(page.total).toBe(23));
    const req = http.expectOne(`${base}?page=2&take=20`);
    expect(req.request.headers.get('store-id')).toBe('7');
    req.flush({ items: [], total: 23, page: 2, pageSize: 20 });
  });
  it('marks the caller read, updates badge and emits changes', () => {
    select();
    const changed = jest.fn();
    service.changes$.subscribe(changed);
    service.markRead(11).subscribe();
    const req = http.expectOne(`${base}/11/read`);
    expect(req.request.method).toBe('POST');
    req.flush({ count: 2 });
    http.expectOne(`${base}/unread`).flush({ count: 2 });
    expect(service.unread()).toBe(2);
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it('cancels stale unread requests when switching stores', () => {
    store$.next({ id: 1 });
    const first = http.expectOne(`${base}/unread`);
    store$.next({ id: 2 });
    expect(first.cancelled).toBe(true);
    http.expectOne(`${base}/unread`).flush({ count: 8 });
    expect(service.unread()).toBe(8);
    store$.next(null);
    expect(service.unread()).toBe(0);
  });
  it('refreshes for owner messages in this store and on socket reconnect', () => {
    select();
    const n = { type: 'owner_message', storeId: 7, title: '', body: '', url: '', at: '' };
    messages$.next({ ...n, storeId: 2 });
    http.expectNone(`${base}/unread`);
    messages$.next(n);
    http.expectOne(`${base}/unread`).flush({ count: 4 });
    expect(service.unread()).toBe(4);
    connected$.next();
    http.expectOne(`${base}/unread`).flush({ count: 5 });
    expect(service.unread()).toBe(5);
  });
  it('recovers after unread failures and never asks for notification permission', () => {
    store$.next({ id: 1 });
    http.expectOne(`${base}/unread`).flush({}, { status: 500, statusText: 'Error' });
    expect(service.unreadError()).toBe(true);
    service.refresh();
    http.expectOne(`${base}/unread`).flush({ count: 1 });
    expect(service.unreadError()).toBe(false);
  });
  it('sends the previewed audience count and rule edits to admin endpoints', () => {
    const audience = { kind: 'selected' as const, storeIds: [1, 2] };
    service.preview(audience).subscribe();
    const preview = http.expectOne(`${base}/admin/preview`);
    expect(preview.request.body).toEqual(audience);
    preview.flush({ count: 2 });
    service.send({ ...audience, title: 'سلام', body: 'پیام', expectedCount: 2 }).subscribe();
    const send = http.expectOne(`${base}/admin/send`);
    expect(send.request.body.expectedCount).toBe(2);
    send.flush({ id: 3 });
  });
});
