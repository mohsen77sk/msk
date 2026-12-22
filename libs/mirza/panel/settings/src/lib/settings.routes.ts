import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { UserService } from '@msk/mirza/shell/core/user';
import { map, take } from 'rxjs';
import { Routes } from '@angular/router';
import { SettingsComponent } from './settings.component';

import { scopeLoader } from '@msk/shared/utils/transloco';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideMenuTranslocoScope } from '@msk/mirza/panel/menu';

export const routes: Routes = [
  {
    path: '',
    component: SettingsComponent,
    providers: [
      provideTranslocoScope({
        scope: 'settings',
        loader: scopeLoader((lang: string, root: string) => import(`./${root}/${lang}.json`)),
      }),
      // The menu dialogs opened from this page use the menu translations
      provideMenuTranslocoScope(),
    ],
  },
];

// Billing remains accessible to all members; checkout/history enforce billing.manage.
export const billingRoutes: Routes = [
  {
    path: 'admin',
    canActivate: [
      () => {
        const router = inject(Router);
        return inject(UserService)
          .get()
          .pipe(
            take(1),
            map((user) => user.isSuperAdmin === true || router.createUrlTree(['/panel/settings/subscription'])),
          );
      },
    ],
    loadComponent: () =>
      import('./subscription/admin-subscription.component').then((m) => m.AdminSubscriptionComponent),
  },
  {
    path: 'result',
    loadComponent: () => import('./subscription/subscription.component').then((m) => m.SubscriptionComponent),
    data: { billingResult: true },
  },
  {
    path: '',
    loadComponent: () => import('./subscription/subscription.component').then((m) => m.SubscriptionComponent),
  },
];
