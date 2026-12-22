import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AdminSubscription, AdminSubscriptionUpdate, BillingService } from '@msk/mirza/shell/core/store';
import { MskAlertComponent } from '@msk/shared/ui/alert';
import { MskSpinnerDirective } from '@msk/shared/directives/spinner';
import { finalize } from 'rxjs';
import { format, isValid, parse } from 'date-fns-jalali';
import { persianDigits } from './subscription-format';

@Component({
  selector: 'mz-admin-subscription-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MskAlertComponent,
    MskSpinnerDirective,
  ],
  templateUrl: './admin-subscription-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminSubscriptionDialogComponent implements AfterViewInit {
  readonly dialogRef = inject(MatDialogRef<AdminSubscriptionDialogComponent, AdminSubscription>);
  readonly store = inject<AdminSubscription>(MAT_DIALOG_DATA);
  private readonly billing = inject(BillingService);
  private readonly destroyRef = inject(DestroyRef);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  plan: NonNullable<AdminSubscriptionUpdate['plan']> = this.store.plan ?? 'trial';
  endsAt = this.store.endsAt ? persianDigits(format(new Date(this.store.endsAt), 'yyyy/MM/dd')) : '';
  addDays = '';

  ngAfterViewInit(): void {
    this.dialogRef.updateSize('560px');
  }

  changePlan(plan: NonNullable<AdminSubscriptionUpdate['plan']>) {
    this.plan = plan;
    if (plan === 'complimentary') this.endsAt = '';
  }

  save() {
    const store = this.store;
    if (!store || this.saving()) return;
    this.error.set('');
    this.message.set('');
    const ascii = (value: string) => value.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).trim();
    const update: AdminSubscriptionUpdate = {};
    if (this.plan !== (store.plan ?? 'trial')) update.plan = this.plan;
    const originalDate = store.endsAt ? format(new Date(store.endsAt), 'yyyy/MM/dd') : '';
    const end = ascii(this.endsAt);
    if (end !== originalDate) {
      const parsed = parse(end, 'yyyy/MM/dd', new Date());
      if (end && (!isValid(parsed) || format(parsed, 'yyyy/MM/dd') !== end)) {
        this.error.set('تاریخ شمسی معتبر با قالب سال/ماه/روز وارد کنید.');
        return;
      }
      update.endsAt = end ? parsed.toISOString() : null;
    }
    if (this.addDays.trim()) {
      const days = Number(ascii(this.addDays));
      if (!Number.isInteger(days) || days < 1 || days > 36500) {
        this.error.set('تعداد روز باید عدد صحیح بین ۱ تا ۳۶۵۰۰ باشد.');
        return;
      }
      update.addDays = days;
    }
    if (!Object.keys(update).length) {
      this.message.set('تغییری ثبت نشده است.');
      return;
    }
    this.saving.set(true);
    this.dialogRef.disableClose = true;
    this.billing
      .updateSubscription(store.id, update)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.saving.set(false);
          this.dialogRef.disableClose = false;
        }),
      )
      .subscribe({
        next: (saved) => {
          this.dialogRef.close(saved);
        },
        error: () => this.error.set('ذخیره اشتراک ناموفق بود. دوباره تلاش کنید.'),
      });
  }
}
