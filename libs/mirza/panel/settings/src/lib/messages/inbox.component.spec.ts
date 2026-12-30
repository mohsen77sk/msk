import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { NotificationsService, OwnerMessagesService } from '@msk/mirza/shell/core/notifications';
import { of, Subject } from 'rxjs';
import { InboxComponent } from './inbox.component';

describe('message inbox', () => {
  const message = {
    id: 1,
    storeId: 7,
    title: 'خوش آمدی',
    body: 'کنار تو هستیم',
    link: '/panel/products',
    createdAt: '2026-12-26T10:00:00Z',
    readAt: null,
    source: 'welcome' as const,
  };
  const changes$ = new Subject<void>();
  const messages = {
    storeId$: of(7),
    changes$,
    unread: signal(1),
    inbox: jest.fn(() => of({ items: [message], total: 1, page: 1, pageSize: 20 })),
    markRead: jest.fn(() => of({ count: 0 })),
    refresh: jest.fn(),
  };
  const notifications = {
    pushEnabled: signal(false),
    pushSupported: signal(true),
    pushBusy: signal(false),
    permissionDenied: signal(false),
    enablePush: jest.fn(async () => true),
  };
  const navigateByUrl = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [
        InboxComponent,
        TranslocoTestingModule.forRoot({
          langs: { fa: { messages: { inbox: 'پیام‌ها', enablePush: 'اعلان‌ها را روشن کن', enable: 'روشن کردن' } } },
          translocoConfig: { availableLangs: ['fa'], defaultLang: 'fa', missingHandler: { logMissingKey: false } },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: OwnerMessagesService, useValue: messages },
        { provide: NotificationsService, useValue: notifications },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    }).overrideComponent(InboxComponent, { set: { providers: [] } });
  });
  it('renders Persian messages and Jalali dates; only requests permission on click', async () => {
    const fixture = TestBed.createComponent(InboxComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('خوش آمدی');
    expect(fixture.nativeElement.querySelector('time').textContent).toContain('۱۴۰۵');
    expect(notifications.enablePush).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('.messages-push button').click();
    await fixture.whenStable();
    expect(notifications.enablePush).toHaveBeenCalledTimes(1);
  });
  it('marks read before following the message link', () => {
    const fixture = TestBed.createComponent(InboxComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.message-row').click();
    expect(messages.markRead).toHaveBeenCalledWith(1);
    expect(navigateByUrl).toHaveBeenCalledWith('/panel/products');
    expect(messages.markRead.mock.invocationCallOrder[0]).toBeLessThan(navigateByUrl.mock.invocationCallOrder[0]);
  });
  it('reloads on live changes', () => {
    const fixture = TestBed.createComponent(InboxComponent);
    fixture.detectChanges();
    const calls = messages.inbox.mock.calls.length;
    changes$.next();
    expect(messages.inbox.mock.calls.length).toBe(calls + 1);
  });
});
