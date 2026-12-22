import { UnsavedWorkRegistry } from '@msk/shared/utils/service-worker';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { CustomersService } from '@msk/mirza/panel/customers';
import { ProductsService, ProductUnit } from '@msk/mirza/panel/products';
import { PaymentTypesService } from '@msk/mirza/panel/payment-types';
import { QuickNote, QuickNotesService } from '@msk/mirza/panel/quick-notes';
import { StoreService } from '@msk/mirza/shell/core/store';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { of } from 'rxjs';
import { SalesService } from '../../sales.service';
import { SaleInvoice } from '../../sales.types';
import { SaleReceiptPrintService } from '../../print/print.service';
import { SalesCardDetailsComponent } from './details.component';

const saved = new SaleInvoice({
  id: 1,
  number: '1',
  saleDate: new Date(),
  source: 'pos',
  snappfoodOrderId: null,
  tax: 0,
  deliveryFee: 0,
  discount: 10,
  total: 230,
  saleItems: [
    {
      product: { id: 7, name: 'قهوه', sellPrice: 999, unit: ProductUnit.PIECE },
      quantity: 2,
      unitPrice: 100,
      total: 240,
      note: 'داغ، شیر اضافه',
      addons: [{ quickNoteId: 9, label: 'شیر اضافه', price: 20, quantity: 1 }],
    },
  ],
  paymentTypes: [{ paymentType: { id: 1, name: 'نقدی' }, value: 230 }],
} as unknown as SaleInvoice);

describe('Editing sales with add-ons', () => {
  const sales = { updateSaleInvoice: jest.fn(() => of(saved)) };
  let component: SalesCardDetailsComponent;

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { action: signal('edit'), item: signal(saved) } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: MatDialog, useValue: {} },
        { provide: SalesService, useValue: sales },
        { provide: QuickNotesService, useValue: { getQuickNotes: () => of([]) } },
        { provide: StoreService, useValue: { currentStore: null } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        ...[
          ProductsService,
          CustomersService,
          PaymentTypesService,
          SaleReceiptPrintService,
          MskSnackbarService,
          MskConfirmationService,
        ].map((provide) => ({ provide, useValue: {} })),
      ],
    });
    component = TestBed.runInInjectionContext(() => {
      const instance = new SalesCardDetailsComponent();
      instance.ngOnInit();
      return instance;
    });
  });

  it('protects create/edit dialogs, including switching from view to edit', () => {
    const registry = TestBed.inject(UnsavedWorkRegistry);
    const data = TestBed.inject(MAT_DIALOG_DATA);
    expect(registry.hasUnsavedWork()).toBe(true);
    data.action.set('view');
    expect(registry.hasUnsavedWork()).toBe(false);
    data.action.set('edit');
    expect(registry.hasUnsavedWork()).toBe(true);
    data.action.set('new');
    expect(registry.hasUnsavedWork()).toBe(true);
  });

  it('keeps base price, add-on snapshots and totals when saving an existing sale', () => {
    component.saveAndClose();
    expect(sales.updateSaleInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        total: 230,
        saleItems: [
          {
            productId: 7,
            quantity: 2,
            unitPrice: 100,
            total: 240,
            note: 'داغ',
            addons: [{ quickNoteId: 9, quantity: 1 }],
          },
        ],
      }),
    );
  });

  it('recalculates add-ons and payment after quantity changes', () => {
    const line = component.saleItems.at(0);
    line.controls.quantity.setValue(3);
    expect(line.controls.total.value).toBe(360);
    expect(component.form.controls.total.value).toBe(350);
    component.saveAndClose();
    expect(sales.updateSaleInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ total: 350, paymentTypes: [{ paymentTypeId: 1, value: 350 }] }),
    );
  });

  it('applies percent before tax and delivery and submits an amount after edits', () => {
    TestBed.inject(MAT_DIALOG_DATA).item.set(new SaleInvoice({ ...saved, tax: 15, deliveryFee: 25 }));
    component.setDiscountMode('percent');
    component.setDiscountPercent(12.5, document.createElement('input'));
    expect(component.form.controls.discount.value).toBe(30);
    expect(component.form.controls.total.value).toBe(250);
    component.saleItems.at(0).controls.quantity.setValue(3);
    expect(component.form.controls.discount.value).toBe(45);
    expect(component.form.controls.total.value).toBe(355);
    component.saveAndClose();
    expect(sales.updateSaleInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ discount: 45, total: 355, paymentTypes: [{ paymentTypeId: 1, value: 355 }] }),
    );
    const submitted = (sales.updateSaleInvoice as jest.Mock).mock.calls[0][0];
    expect(submitted).not.toHaveProperty('discountPercent');
  });

  it('clamps percentages, limits precision, handles empty input and restores amount validation', () => {
    const input = document.createElement('input');
    component.setDiscountMode('percent');
    component.setDiscountPercent(101, input);
    expect(input.value).toBe('100');
    expect(component.form.controls.discount.value).toBe(240);
    component.setDiscountPercent(12.56, input);
    expect(input.value).toBe('12.6');
    expect(component.form.controls.discount.value).toBe(30);
    component.setDiscountPercent(null, input);
    expect(component.form.controls.discount.value).toBe(0);
    component.setDiscountMode('amount');
    expect(component.form.controls.discount.value).toBe(10);
    component.form.controls.discount.setValue(241);
    expect(component.form.controls.discount.hasError('discountExceedsSubtotal')).toBe(true);
  });

  it('adds and removes priced chips without changing free text or the saved base price', () => {
    const line = component.saleItems.at(0);
    const note = new QuickNote({ id: 10, label: 'خامه', price: 30 });
    component.toggleQuickNote(line, note);
    expect(line.controls.total.value).toBe(300);
    expect(line.controls.note.value).toBe('داغ');
    component.toggleQuickNote(line, note);
    expect(line.controls.total.value).toBe(240);
    component.removeAddon(line, 9);
    expect(line.controls.total.value).toBe(200);
  });

  it('clears add-ons only when the product changes', () => {
    const line = component.saleItems.at(0);
    line.controls.product.setValue(line.controls.product.value);
    expect(line.controls.addons.value).toHaveLength(1);
    line.controls.product.setValue({ ...line.controls.product.value!, id: 8, sellPrice: 50 });
    expect(line.controls.addons.value).toEqual([]);
    expect(line.controls.note.value).toBeNull();
    expect(line.controls.total.value).toBe(50);
  });
});
