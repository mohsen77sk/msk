import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'mz-subscription-expired-dialog',
  imports: [MatDialogModule, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>اشتراک فروشگاه پایان یافته است</h2>
    <mat-dialog-content>
      برای ثبت فروش، خرید یا هزینه جدید و مشاهده گزارش‌ها، اشتراک را تمدید کنید. اطلاعات فروشگاه و بخش اشتراک در دسترس
      است.
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton mat-dialog-close>بستن</button>
      <a matButton="filled" mat-dialog-close routerLink="/panel/settings/subscription">مشاهده و تمدید اشتراک</a>
    </mat-dialog-actions>
  `,
})
export class SubscriptionExpiredDialogComponent {}
