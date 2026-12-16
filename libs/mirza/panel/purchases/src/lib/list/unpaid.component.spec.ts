import { SettlementsService } from '@msk/mirza/panel/payment-types';
import { StoreAccessService } from '@msk/mirza/shell/core/store';
import { ComponentFixture } from '@angular/core/testing';
import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideRouter, Router } from '@angular/router';
import { provideDateFnsAdapter } from 'ngx-material-date-fns-adapter';
import { faIR } from 'date-fns-jalali/locale';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { VendorsService } from '@msk/mirza/panel/vendors';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { PurchasesUnpaidComponent } from './unpaid.component';
import { PurchasesService } from '../purchases.service';
import { UnpaidInvoicesResponse } from '../unpaid.types';

const empty: UnpaidInvoicesResponse = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
  summary: { unpaidTotal: 0, invoiceCount: 0, partyCount: 0 },
};

describe('Purchases unpaid view', () => {
  let component: PurchasesUnpaidComponent;
  let changes: Subject<void>;
  let service: { changes$: Subject<void>; getUnpaidInvoices: jest.Mock; getUnpaidParties: jest.Mock };
  beforeEach(() => {
    changes = new Subject<void>();
    service = {
      changes$: changes,
      getUnpaidInvoices: jest.fn(() => of(empty)),
      getUnpaidParties: jest.fn(() => of({ items: [], grandTotal: 0, summary: empty.summary })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SettlementsService, useValue: { changes$: new Subject<void>() } },
        { provide: StoreAccessService, useValue: { can: () => false } },
        { provide: PurchasesService, useValue: service },
        { provide: VendorsService, useValue: {} },
      ],
    });
    component = TestBed.runInInjectionContext(() => new PurchasesUnpaidComponent());
  });

  it('starts all time and filters invoice and party requests consistently', () => {
    component.ngOnInit();
    expect(service.getUnpaidInvoices).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(service.getUnpaidParties).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(component.loading()).toBe(false);
  });

  it('drills down into named and unnamed parties and clears the selection', () => {
    component.ngOnInit();
    component.selectParty({ id: 9, name: 'Someone' });
    expect(component.view()).toBe('invoices');
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, vendorId: 9 });
    component.selectParty({ id: null, name: 'نامشخص' });
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, vendorId: 'null' });
    component.clearParty();
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 });
  });

  it('resets pagination on filter changes and refreshes after editing payments', fakeAsync(() => {
    component.ngOnInit();
    component.pageIndex = 3;
    component.filters.controls.search.setValue('  invoice  ');
    tick(251);
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, search: 'invoice' });
    const count = service.getUnpaidInvoices.mock.calls.length;
    changes.next();
    expect(service.getUnpaidInvoices).toHaveBeenCalledTimes(count + 1);
  }));

  it('keeps a drilled-down party when changing dates or search', fakeAsync(() => {
    component.ngOnInit();
    component.selectParty({ id: 9, name: 'Someone' });
    component.filters.controls.search.setValue('invoice');
    tick(251);
    expect(component.selectedParty()?.id).toBe(9);
    component.filters.controls.partyId.setValue(10);
    tick(251);
    expect(component.selectedParty()).toBeNull();
  }));

  it('cancels an older request when a newer filter/page is requested', () => {
    const pending = new Subject<UnpaidInvoicesResponse>();
    service.getUnpaidInvoices.mockReturnValueOnce(pending);
    component.ngOnInit();
    component.selectParty({ id: 9, name: 'Someone' });
    pending.next({ ...empty, summary: { unpaidTotal: 999, invoiceCount: 1, partyCount: 1 } });
    pending.complete();
    expect(component.invoices()?.summary.unpaidTotal).toBe(0);
  });

  it('shows an error without stale data and permits retry', () => {
    service.getUnpaidInvoices.mockReturnValueOnce(throwError(() => new Error('offline')));
    component.ngOnInit();
    expect(component.error()).toBe(true);
    expect(component.invoices()).toBeNull();
    component.retry();
    expect(component.error()).toBe(false);
    expect(component.invoices()).toEqual(empty);
  });
});

describe('Purchases unpaid rendered list', () => {
  let fixture: ComponentFixture<PurchasesUnpaidComponent>;
  const invoice: UnpaidInvoicesResponse = {
    items: [
      {
        id: 7,
        number: '107',
        date: '2026-12-15T12:00:00Z',
        party: null,
        total: 300000,
        paid: 100000,
        unpaid: 200000,
        paymentTypes: [],
      },
    ],
    total: 21,
    page: 1,
    pageSize: 20,
    summary: { unpaidTotal: 4200000, invoiceCount: 21, partyCount: 1 },
  };
  let service: { changes$: Subject<void>; getUnpaidInvoices: jest.Mock; getUnpaidParties: jest.Mock };

  beforeEach(async () => {
    service = {
      changes$: new Subject<void>(),
      getUnpaidInvoices: jest.fn(() => of(invoice)),
      getUnpaidParties: jest.fn(() =>
        of({
          items: [
            {
              party: { id: null, name: null },
              unpaidTotal: 4200000,
              invoiceCount: 21,
              oldestDate: null,
              newestDate: '2026-12-15T12:00:00Z',
            },
          ],
          grandTotal: 4200000,
          summary: invoice.summary,
        }),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [PurchasesUnpaidComponent, MskTranslocoTestingModule({ langs: { en: {} } })],
      providers: [
        { provide: SettlementsService, useValue: { changes$: new Subject<void>() } },
        { provide: StoreAccessService, useValue: { can: () => false } },
        provideRouter([]),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: faIR },
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRR' },
        { provide: PurchasesService, useValue: service },
        { provide: VendorsService, useValue: { getLookupVendors: () => of({ items: [], total: 0 }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PurchasesUnpaidComponent);
  });

  function render(): HTMLElement {
    fixture.detectChanges();
    tick(20);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders party drill-down and invoice links preserving the unpaid tab', fakeAsync(() => {
    void TestBed.inject(Router).navigateByUrl('/?tab=unpaid');
    tick();
    const element = render();
    const party = element.querySelector<HTMLButtonElement>('.content-grid-item button');
    expect(party?.textContent).toContain('نامشخص');
    expect(party?.closest('.content-grid-item')?.textContent).toContain('21');
    expect(element.querySelectorAll('.msk-mat-card-filled')).toHaveLength(3);
    party?.click();
    render();
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, vendorId: 'null' });
    const link = element.querySelector<HTMLAnchorElement>('.content-grid-item a');
    expect(link?.getAttribute('href')).toBe('/card/view/7?tab=unpaid');
    expect(link?.textContent).toContain('107 - نامشخص');
    expect(link?.closest('.content-grid-item')?.textContent).toContain('300,000');
    expect(link?.closest('.content-grid-item')?.textContent).toContain('100,000');
    expect(link?.closest('.content-grid-item')?.textContent).toContain('200,000');
    expect(link?.closest('.content-grid-item')?.textContent).toContain('1405');
  }));

  it('requests the next invoice page through the paginator without changing filter totals', fakeAsync(() => {
    fixture.componentInstance.view.set('invoices');
    const element = render();
    element.querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')?.click();
    render();
    expect(service.getUnpaidInvoices).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
    expect(element.querySelector('.msk-mat-card-filled')?.textContent).toContain('4,200,000');
  }));

  it('renders shared skeleton rows while requests are pending', fakeAsync(() => {
    service.getUnpaidInvoices.mockReturnValue(new Subject<UnpaidInvoicesResponse>());
    const element = render();
    expect(element.querySelector('section')?.getAttribute('aria-busy')).toBe('true');
    expect(element.querySelector('.skeleton-text')).not.toBeNull();
    expect(element.querySelector('.content-grid-item a')).toBeNull();
  }));

  it('renders the shared empty state without summary cards or pagination', fakeAsync(() => {
    service.getUnpaidInvoices.mockReturnValue(of(empty));
    service.getUnpaidParties.mockReturnValue(of({ items: [], grandTotal: 0, summary: empty.summary }));
    const element = render();
    expect(element.querySelector('msk-empty-state')?.textContent).toContain('فاکتور پرداخت‌نشده‌ای یافت نشد');
    expect(element.querySelector('mat-paginator')).toBeNull();
    expect(element.querySelector('.msk-mat-card-filled')).toBeNull();
  }));

  it('retries a failed request from the rendered error state', fakeAsync(() => {
    service.getUnpaidInvoices.mockReturnValueOnce(throwError(() => new Error('offline')));
    const element = render();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    render();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('.content-grid-item button')).not.toBeNull();
  }));
});
