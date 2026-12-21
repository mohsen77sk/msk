import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, provideEnvironmentInitializer, signal } from '@angular/core';

export interface PwaInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type IosNavigator = Navigator & { standalone?: boolean };

/** Browser install state, initialized before routing or page components. */
@Injectable({ providedIn: 'root' })
export class MskPwaInstallService {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly destroyRef = inject(DestroyRef);
  private readonly deferredPrompt = signal<PwaInstallPromptEvent | null>(null);
  private readonly installed = signal(false);
  private readonly prompting = signal(false);
  private readonly requested = signal(false);

  readonly isInstalled = this.installed.asReadonly();
  readonly isPrompting = this.prompting.asReadonly();
  readonly installRequested = this.requested.asReadonly();
  readonly isIos = this.detectIos();
  readonly isIosSafari =
    this.isIos &&
    /Safari/i.test(this.window?.navigator.userAgent ?? '') &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(this.window?.navigator.userAgent ?? '');
  readonly canPrompt = computed(() => !this.isInstalled() && !this.isPrompting() && !!this.deferredPrompt());
  readonly canInstall = computed(() => !this.isInstalled() && (this.canPrompt() || this.isIosSafari));

  constructor() {
    const win = this.window;
    if (!win) return;

    const standalone = win.matchMedia('(display-mode: standalone)');
    const updateInstalled = () => {
      if (standalone.matches || (win.navigator as IosNavigator).standalone) this.markInstalled();
    };
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      if (!this.isInstalled()) this.deferredPrompt.set(event as PwaInstallPromptEvent);
    };
    const onInstalled = () => this.markInstalled();
    win.addEventListener('beforeinstallprompt', beforeInstall);
    win.addEventListener('appinstalled', onInstalled);
    standalone.addEventListener('change', updateInstalled);
    updateInstalled();

    // Consume before initial navigation: auth redirects cannot swallow the intent or
    // accidentally carry it into redirectURL. Preserve other query params/hash/state.
    const url = new URL(win.location.href);
    if (url.searchParams.get('install') === '1') {
      this.requested.set(!this.isInstalled());
      url.searchParams.delete('install');
      win.history.replaceState(win.history.state, '', url.pathname + url.search + url.hash);
    }

    this.destroyRef.onDestroy(() => {
      win.removeEventListener('beforeinstallprompt', beforeInstall);
      win.removeEventListener('appinstalled', onInstalled);
      standalone.removeEventListener('change', updateInstalled);
    });
  }

  dismissInvitation(): void {
    this.requested.set(false);
  }

  /** Must be called directly from a click; do not await anything before prompt(). */
  async prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const event = this.deferredPrompt();
    if (!event || !this.canPrompt()) return 'unavailable';
    this.prompting.set(true);
    this.deferredPrompt.set(null); // Browser prompt events are single-use, even on dismissal.
    this.dismissInvitation();
    try {
      await event.prompt();
      return (await event.userChoice).outcome;
    } catch {
      return 'unavailable';
    } finally {
      this.prompting.set(false);
    }
  }

  private detectIos(): boolean {
    const nav = this.window?.navigator;
    return (
      !!nav &&
      (/iPad|iPhone|iPod/i.test(nav.userAgent) ||
        (/Macintosh|MacIntel/i.test(nav.userAgent + nav.platform) && nav.maxTouchPoints > 1))
    );
  }

  private markInstalled(): void {
    this.installed.set(true);
    this.deferredPrompt.set(null);
    this.dismissInvitation();
  }
}

export const provideMskPwaInstall = () => provideEnvironmentInitializer(() => inject(MskPwaInstallService));
