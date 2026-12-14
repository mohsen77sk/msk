import { DEFAULT_CURRENCY_CODE } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { Store } from '@msk/mirza/shell/core/store';
import { SaleInvoice } from '../sales.types';
import { SaleReceiptPrintComponent } from './print.component';
import { SaleInvoicePrintComponent } from './invoice-print.component';
import { ReceiptPrintData } from './print.types';
import { SaleInvoicePdfService } from './invoice-pdf.service';
import { InvoicePrintData } from './invoice-print.types';

const sale = { id: 1, number: '1', saleItems: [], total: 0 } as unknown as SaleInvoice;
const footer = 'شماره کارت / شبا\n6037991234567890\nIR123456789012345678901234\n<img src=x onerror=alert(1)>';

function store(receiptFooter?: string | null): Store {
  return new Store({ id: 1, name: 'Main', receiptFooter });
}

describe('Receipt footer rendering', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SaleReceiptPrintComponent, SaleInvoicePrintComponent],
      providers: [
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRT' },
        { provide: MAT_DATE_LOCALE, useValue: { code: 'en-US' } },
      ],
    });
  });

  it('prints multiline text and literal markup safely on the 80mm receipt', () => {
    const fixture = TestBed.createComponent(SaleReceiptPrintComponent);
    fixture.componentRef.setInput('data', new ReceiptPrintData(sale, store(footer)));
    fixture.detectChanges();
    const element = fixture.nativeElement.querySelector('.sale-receipt-print__footer') as HTMLElement;
    expect(element.textContent).toBe(footer);
    expect(element.getAttribute('dir')).toBe('auto');
    expect(element.querySelector('img')).toBeNull();
    expect(fixture.componentInstance.html).toContain('&lt;img');
    expect(element.parentElement?.lastElementChild).toBe(element);
  });

  it('prints the invoice footer only with the final PDF page totals', () => {
    const fixture = TestBed.createComponent(SaleInvoicePrintComponent);
    fixture.componentRef.setInput('data', new InvoicePrintData(sale, store(footer)));
    fixture.detectChanges();
    const element = fixture.nativeElement.querySelector('.sale-invoice-print__footer') as HTMLElement;
    expect(element.textContent).toBe(footer);
    expect(element.getAttribute('dir')).toBe('auto');
    expect(element.querySelector('img')).toBeNull();
    expect(fixture.componentInstance.html).toContain('&lt;img');
    fixture.componentRef.setInput('showTotals', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sale-invoice-print__footer')).toBeNull();
  });

  it.each([undefined, null, '', '  \n '])('omits empty footer %j in both formats', (value) => {
    const receipt = TestBed.createComponent(SaleReceiptPrintComponent);
    const invoice = TestBed.createComponent(SaleInvoicePrintComponent);
    receipt.componentRef.setInput('data', new ReceiptPrintData(sale, store(value)));
    invoice.componentRef.setInput('data', new InvoicePrintData(sale, store(value)));
    receipt.detectChanges();
    invoice.detectChanges();
    expect(receipt.nativeElement.querySelector('.sale-receipt-print__footer')).toBeNull();
    expect(invoice.nativeElement.querySelector('.sale-invoice-print__footer')).toBeNull();
  });
});

describe('Invoice footer pagination', () => {
  function pagePlans(footerHeight: number, rowCount: number, rowHeight: number) {
    const service = TestBed.inject(SaleInvoicePdfService);
    const root = document.createElement('div');
    root.style.padding = '0px';
    root.innerHTML =
      '<div class="sale-invoice-print__party-box"></div>' +
      '<table class="sale-invoice-print__items"><thead></thead><tbody>' +
      '<tr></tr>'.repeat(rowCount) +
      '</tbody></table>' +
      '<div class="sale-invoice-print__totals"></div><div class="sale-invoice-print__footer"></div>';
    document.body.appendChild(root);
    const rect = (element: Element, top: number, height: number) => {
      jest.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + height, height } as DOMRect);
    };
    rect(root, 0, 400 + rowCount * rowHeight + 60 + footerHeight);
    rect(root.querySelector('.sale-invoice-print__party-box')!, 0, 360);
    rect(root.querySelector('thead')!, 360, 40);
    rect(root.querySelector('table')!, 360, 40 + rowCount * rowHeight);
    root.querySelectorAll('tr').forEach((row, index) => rect(row, 400 + index * rowHeight, rowHeight));
    rect(root.querySelector('.sale-invoice-print__totals')!, 400 + rowCount * rowHeight, 60);
    rect(root.querySelector('.sale-invoice-print__footer')!, 460 + rowCount * rowHeight, footerHeight);
    const data = new InvoicePrintData(sale, store('Footer'));
    data.items = Array.from({ length: rowCount }, () => ({
      productName: 'Item',
      quantity: 1,
      unitPrice: 0,
      lineTotal: 0,
    }));
    try {
      return service['_computePagePlans'](root, data);
    } finally {
      root.remove();
    }
  }

  it('reserves footer height when deciding whether the final row fits', () => {
    expect(pagePlans(0, 3, 180)).toHaveLength(1);
    const pages = pagePlans(200, 3, 180);
    expect(pages.map((page) => page.items.length)).toEqual([2, 1]);
    expect(pages.map((page) => page.showTotals)).toEqual([false, true]);
  });

  it('moves the totals and footer to their own page when a single final row fills the page', () => {
    const pages = pagePlans(300, 1, 400);
    expect(pages.map((page) => page.items.length)).toEqual([1, 0]);
    expect(pages.map((page) => page.showTotals)).toEqual([false, true]);
  });

  it('also reserves footer space for an invoice with no items', () => {
    expect(pagePlans(650, 0, 0).map((page) => page.showTotals)).toEqual([false, true]);
  });
});
