import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MskDialogComponent } from '@msk/shared/ui/dialog';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskDateTimePipe } from '@msk/shared/pipes/date-time';
import { StoreAccessService } from '@msk/mirza/shell/core/store';
import { catchError, firstValueFrom, of, startWith, switchMap } from 'rxjs';
import {
  InvoiceSettlementDetail,
  SettlementContext,
  settlementError,
  SettlementsService,
  settlementStatus,
} from './settlements.service';
import { SettlementActionsComponent } from './settlement-actions.component';
@Component({
  selector: 'mz-void-settlement-dialog',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MskDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<msk-dialog title="ابطال پرداخت" [hasAction]="true" [primaryAction]="save" [closeDisabled]="saving()"
      ><div msk-dialog-content class="flex flex-col gap-4">
        <p>با ابطال، مبلغ پرداخت به مانده فاکتورها بازمی‌گردد.</p>
        <mat-form-field
          ><mat-label>دلیل ابطال</mat-label><textarea matInput [formControl]="reason" maxlength="2000"></textarea>
        </mat-form-field>
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
      </div></msk-dialog
    ><ng-template #save
      ><button matButton [disabled]="!reason.value.trim() || reason.invalid || saving()" (click)="submit()">
        ابطال
      </button></ng-template
    >`,
})
export class VoidSettlementDialogComponent {
  private id = inject<number>(MAT_DIALOG_DATA);
  private api = inject(SettlementsService);
  private ref = inject(MatDialogRef<VoidSettlementDialogComponent>);
  reason = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(2000)] });
  saving = signal(false);
  error = signal('');
  async submit() {
    if (!this.reason.value.trim() || this.reason.invalid || this.saving()) return;
    this.saving.set(true);
    this.ref.disableClose = true;
    try {
      await firstValueFrom(this.api.void(this.id, this.reason.value));
      this.ref.close(true);
    } catch (e) {
      this.error.set(settlementError(e));
    } finally {
      this.saving.set(false);
      this.ref.disableClose = false;
    }
  }
}
@Component({
  selector: 'mz-settlement-history',
  imports: [MatButtonModule, MskCurrencyPipe, MskDateTimePipe, SettlementActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="border-t py-4" aria-label="سابقه پرداخت">
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (detail(); as invoice) {
      <div class="flex flex-wrap items-center gap-4">
        <span>پرداخت‌شده: {{ invoice.paid | mskCurrency }}</span
        ><span>مانده: {{ invoice.outstanding | mskCurrency }}</span
        ><span class="msk-mat-card-filled rounded px-3 py-1">{{ labels[invoice.status] }}</span>
      </div>
      <mz-settlement-actions [context]="context()" />
      <p class="my-3">سابقه پرداخت</p>
      @for (payment of invoice.settlements; track $index) {
        <div class="msk-mat-card-filled mb-2 flex flex-wrap items-center justify-between gap-2 rounded p-3">
          <div>
            <div>{{ payment.paidAt | mskDateTime: 'shortDate' }} — {{ payment.paymentTypeName }}</div>
            <div>{{ payment.allocatedAmount ?? payment.amount | mskCurrency }}</div>
            @if (payment.note) {
              <p>{{ payment.note }}</p>
            }
            @if (payment.reference) {
              <p>{{ payment.reference }}</p>
            }
          </div>
          @if (payment.voidedAt) {
            <span>ابطال‌شده: {{ payment.voidReason }}</span>
          } @else if (allowed()) {
            <button matButton (click)="voidPayment(payment.id)">ابطال</button>
          }
        </div>
      } @empty {
        <p>پرداختی ثبت نشده است.</p>
      }
    }
  </section>`,
})
export class SettlementHistoryComponent implements OnInit {
  context = input.required<SettlementContext>();
  private api = inject(SettlementsService);
  private access = inject(StoreAccessService);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);
  detail = signal<InvoiceSettlementDetail | null>(null);
  error = signal('');
  labels = settlementStatus;
  allowed() {
    return this.access.can(this.context().side === 'sale' ? 'payments.receive' : 'payments.pay');
  }
  ngOnInit() {
    this.api.changes$
      .pipe(
        startWith(null),
        switchMap(() =>
          this.api.detail(this.context().side, this.context().invoiceId ?? 0).pipe(
            catchError((e) => {
              this.error.set(settlementError(e));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((d) => this.detail.set(d));
  }
  voidPayment(id: number) {
    this.dialog.open(VoidSettlementDialogComponent, { data: id, width: '480px', maxWidth: '100vw' });
  }
}

@Component({
  selector: 'mz-settlement-history-dialog',
  imports: [MskDialogComponent, SettlementHistoryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<msk-dialog title="سابقه پرداخت"
    ><div msk-dialog-content><mz-settlement-history [context]="context" /></div
  ></msk-dialog>`,
})
export class SettlementHistoryDialogComponent {
  readonly context = inject<SettlementContext>(MAT_DIALOG_DATA);
}
@Component({
  selector: 'mz-settlement-history-button',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button matButton (click)="open()">سابقه پرداخت</button>`,
})
export class SettlementHistoryButtonComponent {
  context = input.required<SettlementContext>();
  private dialog = inject(MatDialog);
  open() {
    this.dialog.open(SettlementHistoryDialogComponent, { data: this.context(), width: '640px', maxWidth: '100vw' });
  }
}
