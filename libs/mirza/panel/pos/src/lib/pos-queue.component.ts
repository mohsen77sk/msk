import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { SaleInvoice, SaleReceiptPrinter } from '@msk/mirza/panel/sales';
import { PosOfflineService, PosOutboxEntry } from './pos-offline.service';

@Component({
  selector: 'mz-pos-queue',
  imports: [DatePipe, MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>صف فروش‌های این فروشگاه</h2>
    <mat-dialog-content dir="rtl">
      @if (offline.error()) {
        <p role="alert">{{ offline.error() }}</p>
      }
      @for (entry of offline.entries(); track entry.id) {
        <article class="border-b py-4">
          <p>{{ entry.receipt.number }} — {{ entry.createdAt | date: 'yyyy/MM/dd HH:mm' }}</p>
          <p>{{ entry.state === 'failed' ? 'ناموفق' : 'در صف ارسال' }}</p>
          @if (entry.error) {
            <p role="alert">{{ entry.error }}</p>
          }
          <button matButton (click)="print(entry)">چاپ رسید</button>
          @if (entry.state === 'failed') {
            <button matButton (click)="retry(entry.id)">تلاش دوباره</button>
            <button matButton (click)="remove(entry.id)">حذف</button>
          }
        </article>
      } @empty {
        <p>فروشی در صف نیست</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions><button matButton mat-dialog-close>بستن</button></mat-dialog-actions>
  `,
})
export class PosQueueComponent {
  readonly offline = inject(PosOfflineService);
  private _confirmation = inject(MskConfirmationService);
  private _snackbar = inject(MskSnackbarService);
  private _printer = inject(SaleReceiptPrinter);

  print(entry: PosOutboxEntry): void {
    if (!this._printer.print(new SaleInvoice(entry.receipt), entry.store, entry.receipt.number)) {
      this._snackbar.error('پنجره چاپ مسدود شده است');
    }
  }

  retry(id: string): void {
    void this.offline.retry(id).catch(() => this._snackbar.error('ارسال مجدد انجام نشد'));
  }

  remove(id: string): void {
    this._confirmation
      .open({
        icon: { show: false },
        title: 'حذف فروش ناموفق',
        message: 'این فروش از صف حذف می‌شود و به سرور ارسال نخواهد شد. ادامه می‌دهید؟',
        actions: { confirm: { label: 'حذف' }, cancel: { label: 'انصراف' } },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'confirmed') {
          void this.offline.deleteFailed(id).catch(() => this._snackbar.error('حذف انجام نشد'));
        }
      });
  }
}
