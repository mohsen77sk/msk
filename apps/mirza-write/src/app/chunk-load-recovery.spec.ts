import { DOCUMENT } from '@angular/common';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationError, Router, provideRouter } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { ChunkLoadRecovery, isChunkLoadError, provideChunkLoadRecovery } from './chunk-load-recovery';

describe('ChunkLoadRecovery', () => {
  let reload: jest.Mock;

  const createRecovery = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: { sessionStorage, location: { reload } } } }],
    });
    return TestBed.inject(ChunkLoadRecovery);
  };

  beforeEach(() => {
    sessionStorage.clear();
    reload = jest.fn();
    jest.spyOn(Date, 'now').mockReturnValue(100_000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    sessionStorage.clear();
  });

  it.each([
    new TypeError('Failed to fetch dynamically imported module: https://cafemirza.ir/chunk-123.js'),
    new TypeError('Importing a module script failed.'),
    new TypeError('error loading dynamically imported module'),
    Object.assign(new Error('Loading chunk 123 failed.'), { name: 'ChunkLoadError' }),
    { rejection: new Error('Failed to fetch dynamically imported module') },
    { ngOriginalError: new Error('Importing a module script failed') },
  ])('reloads for a chunk failure: %s', (error) => {
    expect(createRecovery().recover(error)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('ignores other errors and cyclic wrappers', () => {
    const recovery = createRecovery();
    const error = { message: 'Failed to fetch', cause: {} };
    error.cause = error;
    expect(isChunkLoadError(error)).toBe(false);
    expect(recovery.recover(new Error('An ordinary application error'))).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('shares the 10-second guard across page instances and allows recovery after expiry', () => {
    const recovery = createRecovery();
    expect(recovery.reload()).toBe(true);
    expect(recovery.reload()).toBe(false);

    jest.spyOn(Date, 'now').mockReturnValue(109_999);
    expect(createRecovery().reload()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    jest.spyOn(Date, 'now').mockReturnValue(110_000);
    expect(createRecovery().reload()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it.each(['getItem', 'setItem'] as const)('does not reload when sessionStorage.%s is blocked', (method) => {
    jest.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error('Storage blocked');
    });
    expect(createRecovery().reload()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('provideChunkLoadRecovery', () => {
  it('handles a real lazy-route rejection and service-worker unrecoverable events', async () => {
    const recover = jest.fn();
    const reload = jest.fn();
    const unrecoverable = new Subject<{ reason: string }>();
    const error = new TypeError('Failed to fetch dynamically imported module: /chunk-old.js');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sign-in', loadChildren: () => Promise.reject(error) }]),
        { provide: ChunkLoadRecovery, useValue: { recover, reload } },
        { provide: SwUpdate, useValue: { isEnabled: true, unrecoverable } },
        provideChunkLoadRecovery(),
      ],
    });
    const initializers = TestBed.inject(ApplicationInitStatus);
    initializers.runInitializers();
    await initializers.donePromise;

    const router = TestBed.inject(Router);
    const navigationErrors: NavigationError[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationError) navigationErrors.push(event);
    });
    await expect(router.navigateByUrl('/sign-in')).rejects.toBe(error);
    expect(navigationErrors).toHaveLength(1);
    expect(recover).toHaveBeenCalledWith(error);

    unrecoverable.next({ reason: 'Missing cached chunk' });
    expect(reload).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();
    unrecoverable.next({ reason: 'After teardown' });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
