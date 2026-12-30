import { superAdminGuard } from './super-admin.guard';
import { Routes } from '@angular/router';
import { SettingsComponent } from './settings.component';
import { storePageResolver } from '@msk/mirza/shell/core/store';
import { snappfoodUnsavedGuard } from './snappfood/snappfood.guard';

import { scopeLoader } from '@msk/shared/utils/transloco';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideMenuTranslocoScope } from '@msk/mirza/panel/menu';

export const routes: Routes = [
  {
    path: 'snappfood',
    resolve: { access: storePageResolver('/panel/settings') },
    canDeactivate: [snappfoodUnsavedGuard],
    loadComponent: () => import('./snappfood/snappfood.component').then((m) => m.SnappfoodComponent),
  },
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
    canActivate: [superAdminGuard],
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

export const messagesRoutes: Routes = [
  {
    path: 'admin',
    canActivate: [superAdminGuard],
    loadComponent: () => import('./messages/admin-messages.component').then((m) => m.AdminMessagesComponent),
  },
  { path: '', loadComponent: () => import('./messages/inbox.component').then((m) => m.InboxComponent) },
];
