import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AdminSubscription, AdminSubscriptionUpdate, BillingService } from '@msk/mirza/shell/core/store';
import { finalize } from 'rxjs';
import { format, isValid, parse } from 'date-fns-jalali';
import { persianDate, persianDigits } from './subscription-format';

@Component({
  selector: 'mz-admin-subscription',
  imports: [FormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './admin-subscription.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [':host { display: flex; flex: 1; min-width: 0; }'],
})
export class AdminSubscriptionComponent {
  private readonly billing = inject(BillingService);
  private readonly destroyRef = inject(DestroyRef);
  readonly stores = signal<AdminSubscription[]>([]);
  readonly selected = signal<AdminSubscription | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly date = persianDate;
  readonly digits = persianDigits;
  readonly plans = { trial: 'آزمایشی', monthly: 'ماهانه', yearly: 'سالانه', complimentary: 'هدیه' };
  plan: NonNullable<AdminSubscriptionUpdate['plan']> = 'trial';
  endsAt = '';
  addDays = '';

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.billing
      .adminStores()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (stores) => this.stores.set(stores),
        error: () => this.error.set('دریافت فروشگاه‌ها ناموفق بود. دسترسی مدیر کل لازم است.'),
      });
  }

  select(store: AdminSubscription) {
    this.selected.set(store);
    this.plan = store.plan ?? 'trial';
    this.endsAt = store.endsAt ? persianDigits(format(new Date(store.endsAt), 'yyyy/MM/dd')) : '';
    this.addDays = '';
    this.error.set('');
    this.message.set('');
  }

  changePlan(plan: NonNullable<AdminSubscriptionUpdate['plan']>) {
    this.plan = plan;
    if (plan === 'complimentary') this.endsAt = '';
  }

  save() {
    const store = this.selected();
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
    this.billing
      .updateSubscription(store.id, update)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (saved) => {
          this.stores.update((stores) => stores.map((item) => (item.id === saved.id ? saved : item)));
          this.select(saved);
          this.message.set('اشتراک فروشگاه به‌روز شد.');
          this.billing
            .load()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({ error: () => undefined });
        },
        error: () => this.error.set('ذخیره اشتراک ناموفق بود. دوباره تلاش کنید.'),
      });
  }
}
