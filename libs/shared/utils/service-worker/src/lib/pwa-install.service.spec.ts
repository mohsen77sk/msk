import { DOCUMENT } from '@angular/common';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MskPwaInstallService, PwaInstallPromptEvent, provideMskPwaInstall } from './pwa-install.service';

describe('MskPwaInstallService', () => {
  let win: EventTarget & {
    navigator: Partial<Navigator> & { standalone?: boolean };
    location: URL;
    history: { state: unknown; replaceState: jest.Mock };
    matchMedia: jest.Mock;
  };
  let media: EventTarget & { matches: boolean };

  function setup(
    options: { ua?: string; touches?: number; standalone?: boolean; iosStandalone?: boolean; url?: string } = {},
  ) {
    media = Object.assign(new EventTarget(), { matches: options.standalone ?? false });
    win = Object.assign(new EventTarget(), {
      navigator: {
        userAgent: options.ua ?? 'Chrome/140',
        platform: '',
        maxTouchPoints: options.touches ?? 0,
        standalone: options.iosStandalone,
      },
      location: new URL(options.url ?? 'https://app.cafemirza.ir/sign-in'),
      history: { state: { navigationId: 3 }, replaceState: jest.fn() },
      matchMedia: jest.fn(() => media),
    });
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: win } }, provideMskPwaInstall()],
    });
    // Instantiate the environment, without requesting the install service or a page.
    TestBed.inject(Injector);
  }

  function event(outcome: 'accepted' | 'dismissed' = 'accepted') {
    return Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: jest.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome }),
    }) as PwaInstallPromptEvent & { prompt: jest.Mock };
  }

  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['Mozilla/5.0 (iPhone) AppleWebKit Version/18 Mobile Safari/604.1', 0, true, true],
    ['Mozilla/5.0 (iPad) AppleWebKit Version/18 Mobile Safari/604.1', 0, true, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/18 Safari/605.1', 5, true, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/18 Safari/605.1', 0, false, false],
    ['Mozilla/5.0 (iPhone) CriOS/140 Mobile Safari/604.1', 0, true, false],
    ['Mozilla/5.0 (iPhone) FxiOS/140 Mobile Safari/604.1', 0, true, false],
    ['Mozilla/5.0 Android Chrome/140', 5, false, false],
    ['Mozilla/5.0 Firefox/140', 0, false, false],
  ])('detects install guidance for %s (touches %s)', (ua, touches, ios, guide) => {
    setup({ ua, touches });
    const service = TestBed.inject(MskPwaInstallService);
    expect(service.isIos).toBe(ios);
    expect(service.isIosSafari).toBe(guide);
    expect(service.canInstall()).toBe(guide);
  });

  it.each([{ standalone: true }, { iosStandalone: true }])('hides all install UI in standalone: %s', (options) => {
    setup({ ...options, ua: 'iPhone Safari', url: 'https://app.cafemirza.ir/?install=1' });
    win.dispatchEvent(event());
    const service = TestBed.inject(MskPwaInstallService);
    expect(service.isInstalled()).toBe(true);
    expect(service.canPrompt()).toBe(false);
    expect(service.canInstall()).toBe(false);
    expect(service.installRequested()).toBe(false);
    expect(win.history.replaceState).toHaveBeenCalled();
  });

  it('captures an event during bootstrap, before any page requests the service', async () => {
    setup();
    const prompt = event();
    win.dispatchEvent(prompt);
    const service = TestBed.inject(MskPwaInstallService);
    expect(prompt.defaultPrevented).toBe(true);
    expect(service.canPrompt()).toBe(true);
    expect(prompt.prompt).not.toHaveBeenCalled();
    const result = service.prompt();
    expect(prompt.prompt).toHaveBeenCalledTimes(1); // synchronous user activation
    expect(service.isPrompting()).toBe(true);
    expect(await service.prompt()).toBe('unavailable');
    expect(await result).toBe('accepted');
    expect(service.isPrompting()).toBe(false);
    expect(service.canPrompt()).toBe(false);
    expect(service.isInstalled()).toBe(false); // userChoice is not an install-completed event
    win.dispatchEvent(new Event('appinstalled'));
    expect(service.isInstalled()).toBe(true);
    expect(service.canInstall()).toBe(false);
  });

  it('consumes a dismissed event, allowing a later browser event', async () => {
    setup();
    const service = TestBed.inject(MskPwaInstallService);
    const first = event('dismissed');
    win.dispatchEvent(first);
    expect(await service.prompt()).toBe('dismissed');
    expect(await service.prompt()).toBe('unavailable');
    expect(first.prompt).toHaveBeenCalledTimes(1);
    win.dispatchEvent(event());
    expect(service.canPrompt()).toBe(true);
  });

  it('handles a rejected browser prompt without leaving a pending or reusable event', async () => {
    setup();
    const service = TestBed.inject(MskPwaInstallService);
    const prompt = event();
    prompt.prompt.mockRejectedValue(new Error('No user activation'));
    win.dispatchEvent(prompt);
    expect(await service.prompt()).toBe('unavailable');
    expect(service.canPrompt()).toBe(false);
    expect(service.isPrompting()).toBe(false);
  });

  it('removes only install=1, preserving path, query, fragment and navigation state', () => {
    setup({ url: 'https://app.cafemirza.ir/panel/menu?keep=yes&install=1#section' });
    const service = TestBed.inject(MskPwaInstallService);
    expect(service.installRequested()).toBe(true);
    expect(win.history.replaceState).toHaveBeenCalledWith({ navigationId: 3 }, '', '/panel/menu?keep=yes#section');
    expect(service.canInstall()).toBe(false);
    win.dispatchEvent(event());
    expect(service.installRequested()).toBe(true); // intent survives delayed browser eligibility
    service.dismissInvitation();
    expect(service.installRequested()).toBe(false);
  });

  it('does not consume other install parameter values', () => {
    setup({ url: 'https://app.cafemirza.ir/sign-in?install=0' });
    expect(TestBed.inject(MskPwaInstallService).installRequested()).toBe(false);
    expect(win.history.replaceState).not.toHaveBeenCalled();
  });

  it('clears pending intent and prompt when display mode changes', () => {
    setup({ url: 'https://app.cafemirza.ir/?install=1' });
    const service = TestBed.inject(MskPwaInstallService);
    win.dispatchEvent(event());
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    expect(service.canInstall()).toBe(false);
    expect(service.installRequested()).toBe(false);
  });

  it('removes browser listeners when the environment is destroyed', () => {
    setup();
    const service = TestBed.inject(MskPwaInstallService);
    TestBed.resetTestingModule();
    win.dispatchEvent(event());
    win.dispatchEvent(new Event('appinstalled'));
    expect(service.canInstall()).toBe(false);
    expect(service.isInstalled()).toBe(false);
  });
});
