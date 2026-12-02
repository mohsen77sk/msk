import { ApplicationRef, inject, Injectable } from '@angular/core';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { first, firstValueFrom, fromEvent, interval, merge, of, Subject, throttleTime } from 'rxjs';
import { MskServiceWorkerSnackBarComponent } from './service-worker-snack-bar/service-worker-snack-bar.component';

@Injectable({ providedIn: 'root' })
export class MskServiceWorkerService {
  private _appRef = inject(ApplicationRef);
  private _swUpdate = inject(SwUpdate);
  private _matSnackBar = inject(MatSnackBar);

  // Reference to the currently open snack bar, if any
  private _snackBarRef: MatSnackBarRef<MskServiceWorkerSnackBarComponent> | undefined;

  // Manual trigger for on-demand update checks (visibility change, back online)
  private _checkTrigger$ = new Subject<void>();

  /**
   * Constructor
   */
  constructor() {
    // If the service worker is enabled
    if (this._swUpdate.isEnabled) {
      // Recover from an unrecoverable state by reloading the app
      this._swUpdate.unrecoverable.subscribe(() => document.location.reload());

      // Version updates
      this._swUpdate.versionUpdates.subscribe((res: VersionEvent) => {
        if (res.type === 'VERSION_READY') {
          this._handleVersionReady();
        } else if (res.type === 'VERSION_INSTALLATION_FAILED') {
          // The update could not be installed; nothing to do but warn, the next check will retry
          console.warn('Service worker version installation failed 🙁', res);
        }
      });

      // The registration strategy is "registerWhenStable", so wait until the app is stable
      // (giving the service worker a chance to register) before starting the checks
      firstValueFrom(this._appRef.isStable.pipe(first((isStable) => isStable))).then(() =>
        this._startCheckingForUpdates(),
      );
    } else {
      console.warn('Not enable Service Worker 🙁');
    }
  }

  /**
   * Start checking for updates once the app has become stable
   */
  private _startCheckingForUpdates(): void {
    // Check right away, then every 5 minutes, plus whenever the page becomes visible again or
    // the connection is restored. Throttle so we never fire more than one check per 30 seconds.
    merge(of(0), interval(5 * 60 * 1000), this._checkTrigger$)
      .pipe(throttleTime(30_000, undefined, { leading: true, trailing: false }))
      .subscribe(() => this._checkForUpdate());

    // Re-check when the page becomes visible again (tab focus, phone/tablet resumed)
    fromEvent(document, 'visibilitychange').subscribe(() => {
      if (document.visibilityState === 'visible') {
        this._checkTrigger$.next();
      }
    });

    // Re-check when the connection is restored
    fromEvent(window, 'online').subscribe(() => this._checkTrigger$.next());
  }

  /**
   * Check for an update, ignoring failures (it rejects when offline or not registered yet)
   */
  private _checkForUpdate(): void {
    try {
      this._swUpdate.checkForUpdate().catch(() => {
        // Ignore: the check rejects when offline or before the service worker is registered
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Handle a ready version: prompt via the snack bar. No silent reload, so an open POS cart or
   * form is never lost; the user applies the update with one tap.
   */
  private _handleVersionReady(): void {
    // Do not open a second snack bar if one is already open
    if (this._snackBarRef) {
      return;
    }

    // Show the message and keep it open until the user acts on it (no duration)
    this._snackBarRef = this._matSnackBar.openFromComponent(MskServiceWorkerSnackBarComponent);
    this._snackBarRef.afterDismissed().subscribe(() => (this._snackBarRef = undefined));
  }
}
