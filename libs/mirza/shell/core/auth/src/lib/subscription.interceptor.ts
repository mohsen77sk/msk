import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { catchError, throwError } from 'rxjs';
import { SubscriptionExpiredDialogComponent } from './subscription-expired-dialog.component';

export const subscriptionInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(MSK_APP_CONFIG).apiEndpoint;
  if (!req.url.startsWith(`${api}/`)) return next(req);
  const dialog = inject(MatDialog);
  return next(req).pipe(
    catchError((error) => {
      if (error instanceof HttpErrorResponse && error.status === 402 && error.error?.code === 'SUBSCRIPTION_EXPIRED') {
        if (!dialog.getDialogById('subscription-expired')) {
          dialog.open(SubscriptionExpiredDialogComponent, {
            id: 'subscription-expired',
            direction: 'rtl',
            maxWidth: '95vw',
            width: '440px',
          });
        }
      }
      // Preserve the error so forms/offline queues never mark a rejected write as saved.
      return throwError(() => error);
    }),
  );
};
