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
