import { DOCUMENT, Location } from '@angular/common';
import { ApplicationRef, DestroyableInjector, Injector, NgZone } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { BehaviorSubject, Subject } from 'rxjs';
import { MskServiceWorkerService } from './service-worker.service';
import { UnsavedWorkRegistry } from './unsaved-work-registry';

describe('MskServiceWorkerService', () => {
  let injector: DestroyableInjector;
  let destroyed: boolean;
  let stable: BehaviorSubject<boolean>;
  let versions: Subject<VersionEvent>;
  let unrecoverable: Subject<unknown>;
  let navigation: Subject<unknown>;
  let check: jest.Mock;
  let activate: jest.Mock;
  let reload: jest.Mock;
  let assign: jest.Mock;
  let open: jest.Mock;
  let dismissed: Subject<void>;
  let unsaved: boolean;
  let age: number;
  let visibility: string;
  const ready = () =>
    versions.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'v1' },
      latestVersion: { hash: 'v2' },
    });
  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    destroyed = false;
    stable = new BehaviorSubject(false);
    versions = new Subject();
    unrecoverable = new Subject();
    navigation = new Subject();
    dismissed = new Subject();
    check = jest.fn().mockResolvedValue(false);
    activate = jest.fn().mockResolvedValue(true);
    reload = jest.fn();
    assign = jest.fn();
    open = jest.fn().mockReturnValue({ afterDismissed: () => dismissed });
    unsaved = false;
    age = 60_000;
    visibility = 'visible';
    injector = Injector.create({
      providers: [
        MskServiceWorkerService,
        { provide: NgZone, useValue: { run: (fn: () => void) => fn(), runOutsideAngular: (fn: () => void) => fn() } },
        { provide: ApplicationRef, useValue: { isStable: stable } },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: versions,
            unrecoverable,
            checkForUpdate: check,
            activateUpdate: activate,
          },
        },
        { provide: MatSnackBar, useValue: { openFromComponent: open } },
        { provide: Router, useValue: { url: '/pos', events: navigation } },
        { provide: Location, useValue: { prepareExternalUrl: (url: string) => `/app${url}` } },
        { provide: UnsavedWorkRegistry, useValue: { hasUnsavedWork: () => unsaved } },
        {
          provide: DOCUMENT,
          useValue: {
            location: { reload, assign },
            get visibilityState() {
              return visibility;
            },
            addEventListener: document.addEventListener.bind(document),
            removeEventListener: document.removeEventListener.bind(document),
            defaultView: {
              performance: { now: () => age },
              addEventListener: window.addEventListener.bind(window),
              removeEventListener: window.removeEventListener.bind(window),
            },
          },
        },
      ],
    });
  });
  afterEach(() => {
    if (!destroyed) injector.destroy();
    jest.useRealTimers();
  });
  const start = () => injector.get(MskServiceWorkerService);

  it('checks after five seconds even if the app never stabilizes, then every five minutes', async () => {
    start();
    jest.advanceTimersByTime(4999);
    expect(check).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(check).toHaveBeenCalledTimes(1);
    await settle();
    stable.next(true);
    expect(check).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(300_000);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('starts immediately when stable and throttles online/visible triggers', async () => {
    start();
    stable.next(true);
    await settle();
    window.dispatchEvent(new Event('online'));
    expect(check).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(30_000);
    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(check).toHaveBeenCalledTimes(1);
    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(check).toHaveBeenCalledTimes(2);
    await settle();
    jest.advanceTimersByTime(30_000);
    window.dispatchEvent(new Event('online'));
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('retries after an offline check failure and cleans up listeners on destroy', async () => {
    check.mockRejectedValueOnce(new Error('offline'));
    start();
    stable.next(true);
    await settle();
    jest.advanceTimersByTime(30_000);
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(check).toHaveBeenCalledTimes(2);
    injector.destroy();
    destroyed = true;
    jest.advanceTimersByTime(300_000);
    window.dispatchEvent(new Event('online'));
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('does not overlap slow checks', () => {
    check.mockReturnValue(
      new Promise(() => {
        /* awaiting worker registration */
      }),
    );
    start();
    stable.next(true);
    jest.advanceTimersByTime(300_000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('applies a downloaded update even when the first-load client receives no VERSION_READY', async () => {
    check.mockResolvedValue(true);
    start();
    stable.next(true);
    await settle();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('preserves unsaved work when a successful check is the only ready signal', async () => {
    unsaved = true;
    check.mockResolvedValue(true);
    start();
    stable.next(true);
    await settle();
    expect(activate).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
    navigation.next(new NavigationEnd(1, '/sales', '/sales'));
    await settle();
    expect(assign).toHaveBeenCalledWith('/app/sales');
  });

  it.each([false, true])('deduplicates VERSION_READY and a successful check with unsaved=%s', async (dirty) => {
    unsaved = dirty;
    check.mockResolvedValue(true);
    start();
    stable.next(true);
    ready();
    await settle();
    expect(activate).toHaveBeenCalledTimes(dirty ? 0 : 1);
    expect(reload).toHaveBeenCalledTimes(dirty ? 0 : 1);
    expect(open).toHaveBeenCalledTimes(dirty ? 1 : 0);
  });

  it('does not reload or prompt when the check finds no update', async () => {
    start();
    stable.next(true);
    await settle();
    expect(activate).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it.each([
    [60_000, false],
    [14_999, true],
  ])('silently activates for age %s and unsaved=%s', async (value, dirty) => {
    age = value;
    unsaved = dirty;
    start();
    ready();
    await settle();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('waits for activation and deduplicates ready events', async () => {
    let resolve!: (value: boolean) => void;
    activate.mockReturnValue(
      new Promise<boolean>((done) => {
        resolve = done;
      }),
    );
    start();
    ready();
    ready();
    expect(reload).not.toHaveBeenCalled();
    resolve(true);
    await settle();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('prompts persistently at 15 seconds with unsaved work and supports explicit update', async () => {
    age = 15_000;
    unsaved = true;
    start();
    ready();
    ready();
    expect(activate).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][1].duration).toBe(0);
    open.mock.calls[0][1].data.applyUpdate();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads to the redirected target only after successful navigation away', async () => {
    unsaved = true;
    start();
    ready();
    navigation.next(new NavigationStart(1, '/blocked'));
    navigation.next(new NavigationCancel(1, '/blocked', 'guard'));
    navigation.next(new NavigationEnd(2, '/pos?tab=1', '/pos?tab=1'));
    expect(activate).not.toHaveBeenCalled();
    navigation.next(new NavigationEnd(3, '/next', '/sales?filter=open#top'));
    await settle();
    expect(assign).toHaveBeenCalledWith('/app/sales?filter=open#top');
    expect(reload).not.toHaveBeenCalled();
  });

  it('uses the latest successful destination while activation is in progress', async () => {
    let resolve!: (value: boolean) => void;
    activate.mockReturnValue(
      new Promise<boolean>((done) => {
        resolve = done;
      }),
    );
    unsaved = true;
    start();
    ready();
    navigation.next(new NavigationEnd(1, '/sales', '/sales'));
    navigation.next(new NavigationEnd(2, '/dashboard', '/dashboard'));
    resolve(true);
    await settle();
    expect(assign).toHaveBeenCalledWith('/app/dashboard');
  });

  it('reloads even when activation fails, and preserves unrecoverable recovery', async () => {
    activate.mockRejectedValue(new Error('worker restarted'));
    start();
    ready();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    unrecoverable.next({ reason: 'missing asset' });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does nothing when service workers are disabled', () => {
    Object.defineProperty(injector.get(SwUpdate), 'isEnabled', { value: false });
    start();
    jest.advanceTimersByTime(300_000);
    expect(check).not.toHaveBeenCalled();
  });
});
