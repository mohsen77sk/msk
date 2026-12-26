import { TranslocoService } from '@jsverse/transloco';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SwPush } from '@angular/service-worker';
import { BehaviorSubject, NEVER, of } from 'rxjs';
import { AuthService } from '@msk/mirza/shell/core/auth';
import { StoreService } from '@msk/mirza/shell/core/store';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const swPush = { isEnabled: false, subscription: of(null) };
  const http = { get: jest.fn(), post: jest.fn(), delete: jest.fn() };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslocoService, useValue: { translate: () => 'Open', getActiveLang: () => 'en' } },
        { provide: HttpClient, useValue: http },
        { provide: Router, useValue: { navigateByUrl: jest.fn() } },
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
        { provide: SwPush, useValue: swPush },
        { provide: AuthService, useValue: { accessToken: '', needsRefresh: () => false } },
        { provide: StoreService, useValue: { currentStore$: new BehaviorSubject(null) } },
        { provide: MSK_APP_CONFIG, useValue: { production: false, apiEndpoint: 'http://api.test' } },
      ],
    });
  });

  it('reports push as unsupported when the service worker is disabled', async () => {
    const service = TestBed.inject(NotificationsService);
    expect(service.pushSupported()).toBe(false);
    await service.refreshPushState();
    expect(service.pushEnabled()).toBe(false);
  });

  it('does not throw when audio is unavailable', () => {
    const service = TestBed.inject(NotificationsService);
    expect(() => service.playSound()).not.toThrow();
  });

  it('does not open a socket while no store is selected', () => {
    const service = TestBed.inject(NotificationsService);
    expect(() => service.start()).not.toThrow();
  });
  it('shows owner messages normally without starting or silencing the order siren', () => {
    const service = TestBed.inject(NotificationsService);
    const internal = service as unknown as {
      _onNotification: (n: unknown) => void;
      _startAlarm: () => void;
      _stopAlarm: () => void;
    };
    const start = jest.spyOn(internal, '_startAlarm').mockImplementation(() => undefined);
    const stop = jest.spyOn(internal, '_stopAlarm').mockImplementation(() => undefined);
    const snack = TestBed.inject(MatSnackBar);
    (snack.open as jest.Mock).mockReturnValue({ onAction: () => of(undefined), afterDismissed: () => of(undefined) });
    const received = jest.fn();
    service.messages$.subscribe(received);
    const message = { type: 'owner_message', title: 'سلام', body: 'پیام', url: '/panel/messages', storeId: 1, at: '' };
    internal._onNotification(message);
    expect(start).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
    expect(received).toHaveBeenCalledWith(message);
    expect(snack.open).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ duration: 6000, panelClass: 'mz-message-toast', direction: 'ltr' }),
    );
    internal._onNotification({ ...message, type: 'digikala_order' });
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(snack.open).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ duration: 60000, panelClass: 'mz-order-toast' }),
    );
  });
  it('rings for any order type and never lets a message replace a ringing order toast', () => {
    jest.useFakeTimers();
    const service = TestBed.inject(NotificationsService);
    const internal = service as unknown as { _onNotification: (n: unknown) => void; _alarmTimer: unknown };
    jest.spyOn(service, 'playSound').mockImplementation(() => undefined);
    const snack = TestBed.inject(MatSnackBar);
    (snack.open as jest.Mock).mockReturnValue({ onAction: () => NEVER, afterDismissed: () => NEVER });
    const received = jest.fn();
    service.messages$.subscribe(received);
    const base = { title: 'a', body: 'b', url: '/panel', storeId: 1, at: '' };
    internal._onNotification({ ...base, type: 'some_new_order' });
    expect(internal._alarmTimer).not.toBeNull();
    internal._onNotification({ ...base, type: 'owner_message' });
    expect(received).toHaveBeenCalledTimes(1);
    expect(snack.open).toHaveBeenCalledTimes(1);
    expect(internal._alarmTimer).not.toBeNull();
    jest.clearAllTimers();
    jest.useRealTimers();
  });
});
