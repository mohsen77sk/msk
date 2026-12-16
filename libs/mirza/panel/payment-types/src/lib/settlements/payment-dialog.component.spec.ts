import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { PaymentTypesService } from '../payment-types.service';
import { businessDate, SettlementPreview, SettlementsService } from './settlements.service';
import { PaymentDialogComponent, validManualAllocations, validSettlementAmount } from './payment-dialog.component';
describe('settlement dialog', () => {
  let component: PaymentDialogComponent;
  let api: { invoices: jest.Mock; preview: jest.Mock; create: jest.Mock; apply: jest.Mock; list: jest.Mock };
  const preview: SettlementPreview = {
    allocations: [{ invoiceId: 1, amount: 30, before: 60, remaining: 30 }],
    unapplied: 0,
  };
  const ref = { updateSize: jest.fn(), close: jest.fn(), disableClose: false };
  beforeEach(() => {
    api = {
      invoices: jest.fn(() => of({ items: [{ id: 1, number: '101', outstanding: 60 }], total: 1 })),
      preview: jest.fn(() => of(preview)),
      create: jest.fn(() => of({ id: 9 })),
      apply: jest.fn(() => of({ id: 9 })),
      list: jest.fn(() => of({ items: [], total: 0 })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { side: 'sale', party: { id: 4, name: 'مشتری' }, amount: 30 } },
        { provide: MatDialogRef, useValue: ref },
        { provide: SettlementsService, useValue: api },
        {
          provide: PaymentTypesService,
          useValue: {
            getPaymentTypes: () =>
              of({
                items: [
                  { id: 1, name: 'Cash' },
                  { id: 2, name: 'Gift' },
                  { id: 3, name: 'Not paid' },
                ],
              }),
          },
        },
      ],
    });
    component = TestBed.runInInjectionContext(() => new PaymentDialogComponent());
    ref.close.mockClear();
  });
  function start() {
    void component.ngOnInit();
    flushMicrotasks();
    tick(251);
  }
  it('prefills person, excludes noncash methods and previews FIFO', fakeAsync(() => {
    start();
    expect(component.methods().map((p) => p.name)).toEqual(['Cash']);
    expect(api.preview).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 4, allocation: 'fifo', amount: 30 }),
    );
    expect(component.preview()).toEqual(preview);
  }));
  it('rejects invalid precision, negative values and cumulative manual over-allocation', () => {
    for (const value of [0, -1, 1.001, NaN, Infinity]) expect(validSettlementAmount(value)).toBe(false);
    expect(
      validManualAllocations(30, [
        { amount: 20, outstanding: 60 },
        { amount: 20, outstanding: 60 },
      ]),
    ).toBe(false);
    expect(validManualAllocations(30, [{ amount: 31, outstanding: 30 }])).toBe(false);
    expect(
      validManualAllocations(0.3, [
        { amount: 0.1, outstanding: 1 },
        { amount: 0.2, outstanding: 1 },
      ]),
    ).toBe(true);
  });
  it('sends manual selections and clears stale preview immediately after editing', fakeAsync(() => {
    start();
    component.form.controls.allocation.setValue('manual');
    component.setManual(1, '20');
    expect(component.preview()).toBeNull();
    tick(251);
    expect(component.body().allocations).toEqual([{ invoiceId: 1, amount: 20 }]);
    component.setManual(1, '61');
    tick(251);
    expect(component.valid()).toBe(false);
    expect(component.preview()).toBeNull();
  }));
  it('does not submit an older preview while waiting for debounce', fakeAsync(() => {
    const pending = new Subject<SettlementPreview>();
    api.preview.mockReturnValueOnce(pending);
    start();
    component.form.controls.amount.setValue(40);
    pending.next(preview);
    pending.complete();
    expect(component.preview()).toBeNull();
    void component.submit();
    expect(api.create).not.toHaveBeenCalled();
    tick(251);
  }));
  it('keeps idempotency key after server failure and displays Persian error', fakeAsync(() => {
    start();
    const id = component.body().clientRequestId;
    api.create.mockReturnValueOnce(throwError(() => ({ error: { message: 'مبلغ نامعتبر است' } })));
    void component.submit();
    flushMicrotasks();
    expect(component.error()).toBe('مبلغ نامعتبر است');
    expect(ref.close).not.toHaveBeenCalled();
    void component.submit();
    flushMicrotasks();
    expect(api.create.mock.calls[1][0].clientRequestId).toBe(id);
    expect(ref.close).toHaveBeenCalledWith({ id: 9 });
  }));
  it('none leaves manual allocations out and uses the local business date', fakeAsync(() => {
    start();
    component.form.controls.allocation.setValue('none');
    tick(251);
    expect(component.body().allocations).toBeUndefined();
    expect(businessDate(new Date(2026, 0, 2, 0, 1))).toBe('2026-01-02');
  }));
});
