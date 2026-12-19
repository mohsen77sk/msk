import { DOCUMENT, Location } from '@angular/common';
import { ApplicationRef, DestroyRef, inject, Injectable, NgZone } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { filter, fromEvent, interval, merge, of, take, throttleTime, timer } from 'rxjs';
import { MskServiceWorkerSnackBarComponent } from './service-worker-snack-bar/service-worker-snack-bar.component';
import { UnsavedWorkRegistry } from './unsaved-work-registry';

@Injectable({ providedIn: 'root' })
export class MskServiceWorkerService {
  private readonly _appRef = inject(ApplicationRef);
  private readonly _swUpdate = inject(SwUpdate);
  private readonly _matSnackBar = inject(MatSnackBar);
  private readonly _document = inject(DOCUMENT);
  private readonly _router = inject(Router);
  private readonly _location = inject(Location);
  private readonly _unsavedWork = inject(UnsavedWorkRegistry);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _zone = inject(NgZone);
  // performance.now() measures age from page load, including bootstrap time.
  private readonly _pageAge = () => this._document.defaultView?.performance.now() ?? Infinity;
  private _snackBarRef: MatSnackBarRef<MskServiceWorkerSnackBarComponent> | undefined;
  private _pendingPage: string | undefined;
  private _applying = false;
  private _checking = false;
  private _reloadTarget: string | undefined;

  constructor() {
    if (!this._swUpdate.isEnabled) return;

    this._swUpdate.unrecoverable
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this._document.location.reload());

    this._swUpdate.versionUpdates.pipe(takeUntilDestroyed(this._destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this._zone.run(() => this._handleVersionReady());
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        console.warn('Service worker version installation failed', event);
      }
    });

    // Wait for a successful navigation: cancelled/guarded navigation must not lose work.
    this._router.events.pipe(takeUntilDestroyed(this._destroyRef)).subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      if (this._applying) this._reloadTarget = event.urlAfterRedirects;
      if (this._pendingPage !== undefined && this._pagePath(event.urlAfterRedirects) !== this._pendingPage) {
        void this._applyUpdate(event.urlAfterRedirects);
      }
    });

    // Neither registration nor checks may wait indefinitely for sockets/polling to settle.
    // Keep timers outside Angular so the checker itself cannot prevent stability.
    this._zone.runOutsideAngular(() => {
      merge(this._appRef.isStable.pipe(filter(Boolean)), timer(5_000))
        .pipe(take(1), takeUntilDestroyed(this._destroyRef))
        .subscribe(() => this._startCheckingForUpdates());
    });
  }

  private _startCheckingForUpdates(): void {
    const window = this._document.defaultView;
    if (!window) return;
    merge(
      of(0),
      interval(5 * 60 * 1000),
      fromEvent(this._document, 'visibilitychange').pipe(filter(() => this._document.visibilityState === 'visible')),
      fromEvent(window, 'online'),
    )
      .pipe(throttleTime(30_000), takeUntilDestroyed(this._destroyRef))
      .subscribe(() => void this._checkForUpdate());
  }

  private async _checkForUpdate(): Promise<void> {
    if (this._checking || this._applying) return;
    this._checking = true;
    try {
      const ready = await this._swUpdate.checkForUpdate();
      // A newly controlled first-load page may not yet have an NGSW version
      // assignment, so it receives no VERSION_READY. A true result still means
      // the new version is downloaded and ready. Share the guarded apply path.
      if (ready) this._zone.run(() => this._handleVersionReady());
    } catch {
      // Offline or registration failure: a later trigger retries.
    } finally {
      this._checking = false;
    }
  }

  private _handleVersionReady(): void {
    if (this._applying) return;
    if (this._pageAge() < 15_000 || !this._unsavedWork.hasUnsavedWork()) {
      void this._applyUpdate();
      return;
    }
    this._pendingPage = this._pagePath(this._router.url);
    if (this._snackBarRef) return;
    this._snackBarRef = this._matSnackBar.openFromComponent(MskServiceWorkerSnackBarComponent, {
      duration: 0,
      data: { applyUpdate: () => void this._applyUpdate() },
    });
    this._snackBarRef
      .afterDismissed()
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => {
        this._snackBarRef = undefined;
      });
  }

  private async _applyUpdate(target?: string): Promise<void> {
    if (this._applying) return;
    this._applying = true;
    this._reloadTarget = target;
    try {
      await this._swUpdate.activateUpdate();
    } catch {
      // A full navigation can recover even if activation failed (e.g. worker restarted).
    } finally {
      if (this._reloadTarget) {
        this._document.location.assign(this._location.prepareExternalUrl(this._reloadTarget));
      } else {
        this._document.location.reload();
      }
    }
  }

  private _pagePath(url: string): string {
    return url.split(/[?#]/, 1)[0];
  }
}
