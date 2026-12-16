import { DestroyRef, Injectable } from '@angular/core';

/** Page-scoped owners supply live checks; destroying an owner removes its check. */
@Injectable({ providedIn: 'root' })
export class UnsavedWorkRegistry {
  private readonly _checks = new Set<() => boolean>();

  register(check: () => boolean, owner: DestroyRef): void {
    this._checks.add(check);
    owner.onDestroy(() => this._checks.delete(check));
  }

  hasUnsavedWork(): boolean {
    return [...this._checks].some((check) => check());
  }
}
