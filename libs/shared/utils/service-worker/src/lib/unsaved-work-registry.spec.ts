import { DestroyRef } from '@angular/core';
import { UnsavedWorkRegistry } from './unsaved-work-registry';

describe('UnsavedWorkRegistry', () => {
  it('reads live cart/form state and removes each owner independently', () => {
    const registry = new UnsavedWorkRegistry();
    let destroyCart!: () => void;
    let destroyForm!: () => void;
    let lines = 0;
    let editing = false;
    registry.register(() => lines > 0, {
      onDestroy: (fn) => {
        destroyCart = fn;
      },
    } as DestroyRef);
    registry.register(() => editing, {
      onDestroy: (fn) => {
        destroyForm = fn;
      },
    } as DestroyRef);
    expect(registry.hasUnsavedWork()).toBe(false);
    lines = 1;
    expect(registry.hasUnsavedWork()).toBe(true);
    lines = 0;
    editing = true;
    expect(registry.hasUnsavedWork()).toBe(true);
    destroyCart();
    expect(registry.hasUnsavedWork()).toBe(true);
    destroyForm();
    expect(registry.hasUnsavedWork()).toBe(false);
  });
});
