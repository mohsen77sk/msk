import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { StoreAccessService } from '@msk/mirza/shell/core/store';
import { PaymentDialogComponent } from './payment-dialog.component';
import { SettlementContext } from './settlements.service';
@Component({
  selector: 'mz-settlement-actions',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (allowed()) {
    <button matButton (click)="open($event)">{{ context().side === 'sale' ? 'ثبت دریافت' : 'ثبت پرداخت' }}</button>
    @if (credit() > 0) {
      <button matButton (click)="open($event, true)">اعمال علی‌الحساب</button>
    }
  }`,
  host: { class: 'flex flex-wrap items-center' },
})
export class SettlementActionsComponent {
  context = input.required<SettlementContext>();
  credit = input(0);
  private access = inject(StoreAccessService);
  private dialog = inject(MatDialog);
  allowed() {
    return this.access.can(this.context().side === 'sale' ? 'payments.receive' : 'payments.pay');
  }
  open(event: Event, applyCredit = false) {
    event.preventDefault();
    event.stopPropagation();
    this.dialog.open(PaymentDialogComponent, {
      data: { ...this.context(), applyCredit },
      width: '640px',
      maxWidth: '100vw',
    });
  }
}
