import { Route } from '@angular/router';
import { AuthGuard, NoAuthGuard } from '@msk/mirza/shell/core/auth';
import { LayoutComponent } from '@msk/mirza/shell/ui/layout';
import { storePageResolver } from '@msk/mirza/shell/core/store';
import { initialDataResolver } from './shell.resolvers';
import { createRedirectComponent } from './common/dynamic-redirect.component';

export const routes: Route[] = [
  // Redirect empty path to '/panel/dashboard'
  { path: '', pathMatch: 'full', redirectTo: 'panel/dashboard' },
  { path: 'panel', pathMatch: 'full', redirectTo: 'panel/dashboard' },

  // Redirect signed in user to the '/panel/dashboard'
  //
  // After the user signs in, the sign in page will redirect the user to the 'signed-in-redirect'
  // path. eBelow is another redirection for that path to redirect the user to the desird
  // location. This is a small convenience to keep all main routes together here on this file.
  {
    path: 'signed-in-redirect',
    pathMatch: 'full',
    redirectTo: 'panel/dashboard',
  },

  // Auth routes for guests
  {
    path: '',
    canActivate: [NoAuthGuard],
    canActivateChild: [NoAuthGuard],
    component: LayoutComponent,
    data: {
      layoutType: 'empty',
    },
    children: [
      {
        path: 'sign-in',
        loadChildren: () => import('@msk/mirza/auth/sign-in').then((r) => r.routes),
      },
      {
        path: 'sign-up',
        loadChildren: () => import('@msk/mirza/auth/sign-up').then((r) => r.routes),
      },
      {
        path: 'forgot-password',
        loadChildren: () => import('@msk/mirza/auth/forgot-password').then((r) => r.routes),
      },
    ],
  },

  // Auth routes for authenticated users
  {
    path: '',
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    component: LayoutComponent,
    data: {
      layoutType: 'empty',
    },
    children: [
      {
        path: 'onboarding',
        loadChildren: () => import('@msk/mirza/auth/onboarding').then((r) => r.routes),
      },
      {
        path: 'sign-out',
        loadChildren: () => import('@msk/mirza/auth/sign-out').then((r) => r.routes),
      },
    ],
  },

  // Admin routes
  {
    path: '',
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    component: LayoutComponent,
    resolve: {
      initial: initialDataResolver,
    },
    children: [
      // Panel
      {
        path: 'panel',
        children: [
          {
            path: 'redirect',
            component: createRedirectComponent('/panel/dashboard'),
          },
          {
            path: 'dashboard',
            resolve: { access: storePageResolver('/panel/dashboard') },
            loadChildren: () => import('@msk/mirza/panel/dashboard').then((r) => r.routes),
          },
          {
            path: 'customers',
            loadChildren: () => import('@msk/mirza/panel/customers').then((r) => r.routes),
          },
          {
            path: 'vendors',
            resolve: { access: storePageResolver('/panel/vendors') },
            loadChildren: () => import('@msk/mirza/panel/vendors').then((r) => r.routes),
          },
          {
            path: 'product-categories',
            resolve: { access: storePageResolver('/panel/product-categories') },
            loadChildren: () => import('@msk/mirza/panel/product-categories').then((r) => r.routes),
          },
          {
            path: 'payment-types',
            resolve: { access: storePageResolver('/panel/payment-types') },
            loadChildren: () => import('@msk/mirza/panel/payment-types').then((r) => r.routes),
          },
          {
            path: 'quick-notes',
            resolve: { access: storePageResolver('/panel/quick-notes') },
            loadChildren: () => import('@msk/mirza/panel/quick-notes').then((r) => r.routes),
          },
          {
            path: 'products',
            resolve: { access: storePageResolver('/panel/products') },
            loadChildren: () => import('@msk/mirza/panel/products').then((r) => r.routes),
          },
          {
            path: 'menu',
            resolve: { access: storePageResolver('/panel/menu') },
            loadChildren: () => import('@msk/mirza/panel/menu').then((r) => r.routes),
          },
          {
            path: 'purchases',
            resolve: { access: storePageResolver('/panel/purchases') },
            loadChildren: () => import('@msk/mirza/panel/purchases').then((r) => r.routes),
          },
          {
            path: 'sales',
            loadChildren: () => import('@msk/mirza/panel/sales').then((r) => r.routes),
          },
          {
            path: 'expenses',
            resolve: { access: storePageResolver('/panel/expenses') },
            loadChildren: () => import('@msk/mirza/panel/expenses').then((r) => r.routes),
          },
          {
            path: 'members',
            resolve: { access: storePageResolver('/panel/members') },
            loadChildren: () => import('@msk/mirza/panel/members').then((r) => r.routes),
          },
          {
            path: 'messages',
            loadChildren: () => import('@msk/mirza/panel/settings').then((r) => r.messagesRoutes),
          },
          {
            path: 'settings/subscription',
            loadChildren: () => import('@msk/mirza/panel/settings').then((r) => r.billingRoutes),
          },
          {
            path: 'settings',
            resolve: { access: storePageResolver('/panel/settings') },
            loadChildren: () => import('@msk/mirza/panel/settings').then((r) => r.routes),
          },
        ],
      },
    ],
  },

  // POS: full screen (no panel sidebar), still needs auth, the current store and the initial data
  {
    path: '',
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    component: LayoutComponent,
    data: {
      layoutType: 'empty',
    },
    resolve: {
      initial: initialDataResolver,
    },
    children: [
      {
        path: 'pos',
        resolve: { access: storePageResolver('/pos') },
        loadChildren: () => import('@msk/mirza/panel/pos').then((r) => r.routes),
      },
    ],
  },

  // Public digital menu (no auth guards, no initial data resolver)
  {
    path: 'menu',
    component: LayoutComponent,
    data: {
      layoutType: 'empty',
    },
    loadChildren: () => import('@msk/mirza/public/menu').then((r) => r.routes),
  },

  // Error routes & Catch all
  {
    path: '',
    component: LayoutComponent,
    data: {
      layoutType: 'empty',
    },
    children: [
      {
        path: 'internal-server-error',
        loadChildren: () => import('@msk/shared/pages/errors/internal-server-error').then((r) => r.routes),
      },
      {
        path: 'maintenance',
        loadChildren: () => import('@msk/shared/pages/errors/maintenance').then((r) => r.routes),
      },
      {
        path: 'not-found',
        loadChildren: () => import('@msk/shared/pages/errors/not-found').then((r) => r.routes),
      },
      { path: '**', redirectTo: 'not-found' },
    ],
  },
];
