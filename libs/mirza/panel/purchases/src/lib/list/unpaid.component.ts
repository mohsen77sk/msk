import {
  PaymentDialogComponent,
  SettlementContext,
  SettlementHistoryDialogComponent,
  SettlementsService,
  settlementStatus,
} from '@msk/mirza/panel/payment-types';
import { VendorsService, DefaultVendorsSortData } from '@msk/mirza/panel/vendors';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoDirective } from '@jsverse/transloco';
import { StoreAccessService } from '@msk/mirza/shell/core/store';
import { MskAlertComponent } from '@msk/shared/ui/alert';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { MatIconModule } from '@angular/material/icon';
import { MatRippleModule } from '@angular/material/core';
import { MskEmptyStateComponent } from '@msk/shared/ui/empty-state';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { Subject, catchError, debounceTime, forkJoin, merge, of, startWith, switchMap, tap } from 'rxjs';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskDateTimePipe } from '@msk/shared/pipes/date-time';
import { MskFilterDateComponent } from '@msk/shared/ui/filter-date';
import { MskFilterMenuComponent } from '@msk/shared/ui/filter-menu';
import { MskDataSource, MskLookupItem, MskSort } from '@msk/shared/data-access';
import { MskDateRange } from '@msk/shared/utils/datetime';
import { PurchasesService } from '../purchases.service';
import {
  UnpaidInvoice,
  UnpaidInvoicesResponse,
  UnpaidPartiesResponse,
  UnpaidParty,
  UnpaidPartyRow,
} from '../unpaid.types';

@Component({
  selector: 'mz-purchases-unpaid',
  templateUrl: './unpaid.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative flex min-h-0 flex-1 flex-col' },
  imports: [
    DecimalPipe,
    MatMenuModule,
    TranslocoDirective,
    MskAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    ScrollingModule,
    MatIconModule,
    MatRippleModule,
    MskEmptyStateComponent,
    MatPaginatorModule,
    MskCurrencyPipe,
    MskDateTimePipe,
    MskFilterDateComponent,
    MskFilterMenuComponent,
  ],
})
export class PurchasesUnpaidComponent implements OnInit {
  labels = settlementStatus;
  trackById = (_index: number, row: UnpaidInvoice) => row.id;
  trackByParty = (_index: number, row: UnpaidPartyRow) => row.party.id;
  readonly access = inject(StoreAccessService);
  private dialog = inject(MatDialog);
  private settlements = inject(SettlementsService);
  private _service = inject(PurchasesService);
  private _destroyRef = inject(DestroyRef);
  private _reload = new Subject<void>();
  private _partyService = inject(VendorsService);
  // A lookup data source completes on disconnect; each tab owns its instance.
  partyLookupDS = new MskDataSource<MskLookupItem>(
    (params) => this._partyService.getLookupVendors(params),
    new MskSort(DefaultVendorsSortData),
  );
  view = signal<'parties' | 'invoices'>('parties');
  selectedParty = signal<UnpaidParty | null>(null);
  invoices = signal<UnpaidInvoicesResponse | null>(null);
  parties = signal<UnpaidPartiesResponse | null>(null);
  loading = signal(false);
  error = signal(false);
  pageIndex = 0;
  pageSize = 20;
  filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    dateRange: new FormControl<MskDateRange | null>(null),
    partyId: new FormControl<number | null>(null),
  });

  ngOnInit(): void {
    this.filters.controls.partyId.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.selectedParty.set(null));
    merge(
      this.filters.valueChanges.pipe(
        debounceTime(250),
        tap(() => {
          this.pageIndex = 0;
        }),
      ),
      this._reload,
      this._service.changes$,
      this.settlements.changes$,
    )
      .pipe(
        startWith(null),
        switchMap(() => {
          this.loading.set(true);
          this.error.set(false);
          this.invoices.set(null);
          this.parties.set(null);
          const params = this.requestParams();
          return forkJoin({
            invoices: this._service.getUnpaidInvoices(params),
            parties: this._service.getUnpaidParties(params),
          }).pipe(
            catchError(() => {
              this.error.set(true);
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (!result) return;
        if (this.pageIndex > 0 && result.invoices.items.length === 0) {
          this.pageIndex = 0;
          this._reload.next();
          return;
        }
        this.invoices.set(result.invoices);
        this.parties.set(result.parties);
      });
  }

  openPayment(context: SettlementContext): void {
    this.dialog.open(PaymentDialogComponent, { data: context, width: '640px', maxWidth: '100vw' });
  }

  openHistory(context: SettlementContext): void {
    this.dialog.open(SettlementHistoryDialogComponent, { data: context, width: '640px', maxWidth: '100vw' });
  }

  requestParams(): Record<string, string | number> {
    const { search, dateRange, partyId } = this.filters.getRawValue();
    const params: Record<string, string | number> = { page: this.pageIndex + 1, pageSize: this.pageSize };
    if (search.trim()) params['search'] = search.trim();
    if (dateRange?.startDate) params['from'] = dateRange.startDate.toISOString();
    if (dateRange?.endDate) params['to'] = dateRange.endDate.toISOString();
    const selected = this.selectedParty();
    if (selected) params['vendorId'] = selected.id ?? 'null';
    else if (partyId != null) params['vendorId'] = partyId;
    return params;
  }

  selectParty(party: UnpaidParty): void {
    this.filters.controls.partyId.reset(null, { emitEvent: false });
    this.selectedParty.set(party);
    this.view.set('invoices');
    this.pageIndex = 0;
    this._reload.next();
  }

  clearParty(): void {
    this.selectedParty.set(null);
    this.pageIndex = 0;
    this._reload.next();
  }

  changePage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this._reload.next();
  }

  retry(): void {
    this._reload.next();
  }
}
