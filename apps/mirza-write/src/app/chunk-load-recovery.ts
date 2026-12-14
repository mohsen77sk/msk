import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, provideAppInitializer } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationError, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';

const RELOAD_KEY = 'mirza-write:chunk-reload-at';
const RELOAD_COOLDOWN_MS = 10_000;
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i;

export function isChunkLoadError(error: unknown, seen = new Set<unknown>()): boolean {
  if (typeof error === 'string') {
    return CHUNK_ERROR.test(error);
  }
  if (!error || typeof error !== 'object' || seen.has(error)) {
    return false;
  }
  seen.add(error);
  const wrapped = error as Record<string, unknown>;
  return [
    wrapped['name'],
    wrapped['message'],
    wrapped['rejection'],
    wrapped['ngOriginalError'],
    wrapped['cause'],
    wrapped['error'],
  ].some((value) => isChunkLoadError(value, seen));
}

@Injectable({ providedIn: 'root' })
export class ChunkLoadRecovery {
  private readonly _window = inject(DOCUMENT).defaultView;
  private _reloadPending = false;

  recover(error: unknown): boolean {
    return isChunkLoadError(error) && this.reload();
  }

  reload(): boolean {
    if (!this._window || this._reloadPending) {
      return false;
    }

    try {
      const now = Date.now();
      const previous = this._window.sessionStorage.getItem(RELOAD_KEY);
      if (previous !== null && now - Number(previous) < RELOAD_COOLDOWN_MS) {
        return false;
      }
      // Persist before reloading so the next page instance shares the guard.
      this._window.sessionStorage.setItem(RELOAD_KEY, String(now));
    } catch {
      // Without a durable guard, automatic reloads could loop in restricted browsers.
      return false;
    }

    this._reloadPending = true;
    this._window.location.reload();
    return true;
  }
}

export const provideChunkLoadRecovery = () =>
  provideAppInitializer(() => {
    const recovery = inject(ChunkLoadRecovery);
    const destroyRef = inject(DestroyRef);
    inject(Router)
      .events.pipe(takeUntilDestroyed(destroyRef))
      .subscribe((event) => {
        if (event instanceof NavigationError) {
          recovery.recover(event.error);
        }
      });

    const updates = inject(SwUpdate, { optional: true });
    if (updates?.isEnabled) {
      updates.unrecoverable.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => recovery.reload());
    }
  });
