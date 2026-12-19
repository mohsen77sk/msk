import { MskAlertComponent } from '@msk/shared/ui/alert';
import { MskSpinnerDirective } from '@msk/shared/directives/spinner';
import { MskMaskDirective } from '@msk/shared/directives/mask';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MskDialogComponent } from '@msk/shared/ui/dialog';
import { MskDatepickerTouchUiDirective } from '@msk/shared/directives/datepicker-touch-ui';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskCurrencySymbolDirective } from '@msk/shared/directives/currency-symbol';
import { catchError, debounceTime, firstValueFrom, of, startWith, switchMap, tap } from 'rxjs';
import { PaymentTypesService } from '../payment-types.service';
import { PaymentType } from '../payment-types.types';
import {
  businessDate,
  Settlement,
  SettlementBody,
  SettlementContext,
  settlementError,
  SettlementInvoice,
  SettlementPreview,
  SettlementsService,
} from './settlements.service';

export function validSettlementAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 90000000000000 && /^\d+(\.\d{1,2})?$/.test(String(value));
}
export function validManualAllocations(amount: number, choices: { amount: number; outstanding: number }[]): boolean {
  return (
    choices.every(
      (c) =>
        c.amount === 0 ||
        (validSettlementAmount(c.amount) && Math.round(c.amount * 100) <= Math.round(c.outstanding * 100)),
    ) && choices.reduce((s, c) => s + Math.round(c.amount * 100), 0) <= Math.round(amount * 100)
  );
}
@Component({
  selector: 'mz-payment-dialog',
  templateUrl: './payment-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MskAlertComponent,
    MskSpinnerDirective,
    MskMaskDirective,
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MskDialogComponent,
    MskDatepickerTouchUiDirective,
    MskCurrencyPipe,
    MskCurrencySymbolDirective,
  ],
})
export class PaymentDialogComponent implements OnInit {
  readonly data = inject<SettlementContext>(MAT_DIALOG_DATA);
  private api = inject(SettlementsService);
  private methodsApi = inject(PaymentTypesService);
  private ref = inject(MatDialogRef<PaymentDialogComponent>);
  private destroyRef = inject(DestroyRef);
  readonly methods = signal<PaymentType[]>([]);
  readonly invoices = signal<SettlementInvoice[]>([]);
  readonly credits = signal<Settlement[]>([]);
  readonly preview = signal<SettlementPreview | null>(null);
  readonly error = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly requestId = crypto.randomUUID();
  manual: Record<number, number> = {};
  private previewVersion = 0;
  readonly form = new FormGroup({
    amount: new FormControl(this.data.amount ?? 0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01)],
    }),
    paymentTypeId: new FormControl<number | null>(null, Validators.required),
    date: new FormControl(new Date(), Validators.required),
    note: new FormControl('', { nonNullable: true }),
    reference: new FormControl('', { nonNullable: true }),
    allocation: new FormControl<'fifo' | 'manual' | 'none'>('fifo', { nonNullable: true }),
    creditId: new FormControl<number | null>(null),
  });
  get title() {
    return this.data.applyCredit ? 'اعمال علی‌الحساب' : this.data.side === 'sale' ? 'ثبت دریافت' : 'ثبت پرداخت';
  }
  async ngOnInit() {
    this.ref.updateSize('640px');
    try {
      const methods: PaymentType[] = [];
      for (let page = 1; ; page++) {
        const result = await firstValueFrom(
          this.methodsApi.getPaymentTypes({ page, pageSize: 50, sortBy: 'name asc' }),
        );
        methods.push(...result.items);
        if (result.items.length < 50 || methods.length >= result.total) break;
      }
      this.methods.set(methods.filter((m) => !['Gift', 'Not paid'].includes(m.name)));
      this.form.controls.paymentTypeId.setValue(this.methods()[0]?.id ?? null);
      const invoices: SettlementInvoice[] = [];
      for (let page = 1; ; page++) {
        const result = await firstValueFrom(this.api.invoices(this.data, page));
        invoices.push(...result.items);
        if (!result.items.length || invoices.length >= result.total) break;
      }
      this.invoices.set(this.data.invoiceId ? invoices.filter((i) => i.id === this.data.invoiceId) : invoices);
      if (this.data.applyCredit) {
        const credits: Settlement[] = [];
        for (let page = 1, count = 0; ; page++) {
          const result = await firstValueFrom(this.api.list(this.data, page));
          credits.push(...result.items.filter((p) => p.unapplied > 0 && !p.voidedAt));
          count += result.items.length;
          if (!result.items.length || count >= result.total) break;
        }
        this.credits.set(credits);
        if (credits[0]) this.chooseCredit(credits[0].id);
      }
    } catch (e) {
      this.error.set(settlementError(e));
    }
    this.loading.set(false);
    this.form.valueChanges
      .pipe(
        startWith(null),
        tap(() => {
          this.previewVersion++;
          this.preview.set(null);
          this.previewing.set(true);
        }),
        debounceTime(250),
        switchMap(() => {
          const version = this.previewVersion;
          if (!this.valid()) {
            this.previewing.set(false);
            return of(null);
          }
          this.error.set('');
          return this.api.preview(this.body()).pipe(
            tap((result) => {
              if (version === this.previewVersion) this.preview.set(result);
            }),
            catchError((e) => {
              if (version === this.previewVersion) this.error.set(settlementError(e));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.previewing.set(false));
  }
  chooseCredit(id: number) {
    const credit = this.credits().find((p) => p.id === id);
    if (credit)
      this.form.patchValue({
        creditId: id,
        amount: credit.unapplied,
        paymentTypeId: credit.paymentTypeId,
        date: new Date(`${credit.paidAt.slice(0, 10)}T12:00:00`),
      });
  }
  setManual(id: number, value: string | number) {
    this.manual[id] = Number(value);
    this.form.updateValueAndValidity();
  }
  valid() {
    const v = this.form.getRawValue();
    return (
      this.form.valid &&
      validSettlementAmount(v.amount) &&
      (!this.data.applyCredit || !!v.creditId) &&
      (v.allocation !== 'manual' ||
        validManualAllocations(
          v.amount,
          this.invoices().map((i) => ({ amount: this.manual[i.id] ?? 0, outstanding: i.outstanding ?? i.unpaid ?? 0 })),
        ))
    );
  }
  body(): SettlementBody {
    const v = this.form.getRawValue();
    return {
      side: this.data.side,
      [this.data.side === 'sale' ? 'customerId' : 'vendorId']: this.data.party?.id ?? null,
      ...(this.data.invoiceId ? { [this.data.side === 'sale' ? 'saleId' : 'purchaseId']: this.data.invoiceId } : {}),
      amount: v.amount,
      paymentTypeId: v.paymentTypeId ?? 0,
      paidAt: businessDate(v.date ?? new Date()),
      note: v.note,
      reference: v.reference,
      allocation: v.allocation,
      ...(v.allocation === 'manual'
        ? {
            allocations: this.invoices()
              .filter((i) => (this.manual[i.id] ?? 0) > 0)
              .map((i) => ({ invoiceId: i.id, amount: this.manual[i.id] })),
          }
        : {}),
      clientRequestId: this.requestId,
    };
  }
  async submit() {
    if (!this.valid() || !this.preview() || this.previewing() || this.saving()) return;
    this.saving.set(true);
    this.ref.disableClose = true;
    this.error.set('');
    try {
      const body = this.body();
      this.form.disable({ emitEvent: false });
      const result = await firstValueFrom(
        this.data.applyCredit ? this.api.apply(this.form.controls.creditId.value ?? 0, body) : this.api.create(body),
      );
      this.ref.close(result);
    } catch (e) {
      this.error.set(settlementError(e));
    } finally {
      this.form.enable({ emitEvent: false });
      this.saving.set(false);
      this.ref.disableClose = false;
    }
  }
}
