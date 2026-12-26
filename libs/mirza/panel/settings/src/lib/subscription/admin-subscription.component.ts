import { TranslocoDirective } from '@jsverse/transloco';
import { provideMessagesTranslations } from '@msk/mirza/shell/core/notifications';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { AdminSubscription, BillingService } from '@msk/mirza/shell/core/store';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { finalize } from 'rxjs';
import { persianDate } from './subscription-format';
import { AdminSubscriptionDialogComponent } from './admin-subscription-dialog.component';

@Component({
  selector: 'mz-admin-subscription',
  providers: [provideMessagesTranslations()],
  imports: [TranslocoDirective, FormsModule, RouterLink, MatButtonModule, MatDialogModule, MatIconModule],
  templateUrl: './admin-subscription.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [':host { display: flex; flex: 1; min-width: 0; }'],
})
export class AdminSubscriptionComponent {
  private readonly billing = inject(BillingService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MskSnackbarService);
  private readonly destroyRef = inject(DestroyRef);
  readonly stores = signal<AdminSubscription[]>([]);
  readonly search = signal('');
  readonly filteredStores = computed(() => {
    const normalize = (text: string) => text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLocaleLowerCase();
    const query = normalize(this.search());
    return this.stores().filter((store) => normalize(store.name).includes(query));
  });
  readonly loading = signal(false);
  readonly error = signal('');
  readonly date = persianDate;
  readonly plans = { trial: 'آزمایشی', monthly: 'ماهانه', yearly: 'سالانه', complimentary: 'هدیه' };
  readonly labels = {
    active: 'فعال',
    complimentary: 'فعال',
    trial: 'آزمایشی',
    grace: 'مهلت تمدید',
    expired: 'منقضی شده',
  };

  constructor() {
    this.load();
  }

  load() {
    if (this.loading()) return;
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

  edit(store: AdminSubscription) {
    this.dialog
      .open(AdminSubscriptionDialogComponent, { data: store, direction: 'rtl' })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: AdminSubscription | undefined) => {
        if (!saved) return;
        this.stores.update((stores) => stores.map((item) => (item.id === saved.id ? saved : item)));
        this.snack.success('اشتراک فروشگاه به‌روز شد.');
        this.load();
        this.billing
          .load()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ error: () => undefined });
      });
  }
}
