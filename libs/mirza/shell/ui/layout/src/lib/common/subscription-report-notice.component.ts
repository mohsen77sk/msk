import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'mz-subscription-report-notice',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [':host { position: relative; display: flex; flex: 1 1 auto; width: 100%; min-width: 0; }'],
  template: `<div class="page-layout content-scroll" dir="rtl">
    <div class="header min-h-16 border-b"><h1 class="text-headline-small">گزارش‌ها</h1></div>
    <div class="content">
      <section class="msk-mat-card-outlined mx-auto my-8 w-full max-w-xl space-y-4 p-6" role="alert">
        <mat-icon class="text-error">lock</mat-icon>
        <h2 class="text-title-large">برای مشاهده گزارش‌ها اشتراک را تمدید کنید</h2>
        <p>اشتراک فروشگاه و مهلت تمدید آن به پایان رسیده است. پس از تمدید، گزارش‌ها دوباره در دسترس خواهند بود.</p>
        <a matButton="filled" routerLink="/panel/settings/subscription">مشاهده و تمدید اشتراک</a>
      </section>
    </div>
  </div>`,
})
export class SubscriptionReportNoticeComponent {}
