import { CanDeactivateFn } from '@angular/router';
import type { SnappfoodComponent } from './snappfood.component';

export const snappfoodUnsavedGuard: CanDeactivateFn<SnappfoodComponent> = (component) => component.canLeave();
