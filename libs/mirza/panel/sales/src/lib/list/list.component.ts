import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { SalesUnpaidComponent } from './unpaid.component';
import {
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  ViewEncapsulation,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { startWith, tap } from 'rxjs';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatInputModule } from '@angular/material/input';
import { MAT_DATE_LOCALE, MatRippleModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { TranslocoDirective } from '@jsverse/transloco';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskDateTimePipe } from '@msk/shared/pipes/date-time';
import { MskEmptyStateComponent } from '@msk/shared/ui/empty-state';
import { MskFilterDateComponent } from '@msk/shared/ui/filter-date';
import { MskFilterMenuComponent } from '@msk/shared/ui/filter-menu';
import { MskSortMenuComponent, SortMenuItem } from '@msk/shared/ui/sort-menu';
import { MskFabExtendedCollapseDirective } from '@msk/shared/directives/fab-extended-collapse';
import { DateRangeFactory, MskDateRange } from '@msk/shared/utils/datetime';
import { MskDataSource, MskLookupItem, MskPagingRequest, MskSort } from '@msk/shared/data-access';
import { SaleInvoice, DefaultSalesSortData, ISaleInvoiceSummery } from '../sales.types';
import { SalesService } from '../sales.service';
import { DefaultPaymentTypeSortData, PaymentTypesService } from '@msk/mirza/panel/payment-types';
import { DefaultCustomersSortData, CustomersService } from '@msk/mirza/panel/customers';
import { DefaultProductsSortData, ProductsService } from '@msk/mirza/panel/products';
import { Locale } from 'date-fns';
import { StoreCanDirective } from '@msk/mirza/shell/core/store';

@Component({
  selector: 'mz-sales-list',
  templateUrl: './list.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [
    MatButtonToggleModule,
    SalesUnpaidComponent,
    StoreCanDirective,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    RouterOutlet,
    ScrollingModule,
    MatIconModule,
    MatMenuModule,
    MatInputModule,
    MatRippleModule,
    MatButtonModule,
    MatFormFieldModule,
    TranslocoDirective,
    MskCurrencyPipe,
    MskDateTimePipe,
    MskSortMenuComponent,
    MskFilterDateComponent,
    MskFilterMenuComponent,
    MskEmptyStateComponent,
    MskFabExtendedCollapseDirective,
  ],
})
export class SalesListComponent implements OnInit {
  private _destroyRef = inject(DestroyRef);
  private _salesService = inject(SalesService);
  private _productsService = inject(ProductsService);
  private _customersService = inject(CustomersService);
  private _paymentTypeService = inject(PaymentTypesService);
  private _viewport = viewChild.required(CdkVirtualScrollViewport);
  private _matDateLocale = inject(MAT_DATE_LOCALE) as Locale;

  private _injector = inject(Injector);
  private _route = inject(ActivatedRoute);
  private _router = inject(Router);
  unpaidTab = signal(false);

  setTab(tab: string): void {
    void this._router.navigate([], {
      relativeTo: this._route,
      queryParams: { tab: tab === 'unpaid' ? 'unpaid' : null },
      queryParamsHandling: 'merge',
    });
  }

  dataSource!: MskDataSource<SaleInvoice>;
  dataSummery = signal<ISaleInvoiceSummery | undefined>(undefined);
  // Last list request; the summary covers the whole filter, whatever the page.
  private _summaryParams?: MskPagingRequest;

  sortItems: SortMenuItem[] = [
    { key: 'number', label: 'sales.sort.number' },
    { key: 'saleDate', label: 'sales.sort.createdAt' },
  ];
  sortData = new MskSort({
    active: DefaultSalesSortData.active,
    direction: DefaultSalesSortData.direction,
  });
  search = new FormControl<string>('');
  filterForm: FormGroup = new FormGroup({
    dateRange: new FormControl<MskDateRange | null>(DateRangeFactory.fromKey('today', this._matDateLocale)),
    customerId: new FormControl<number | null>(null),
    productId: new FormControl<number | null>(null),
    paymentTypeId: new FormControl<number | null>(null),
  });
  customerLookupDS!: MskDataSource<MskLookupItem>;
  productLookupDS!: MskDataSource<MskLookupItem>;
  paymentTypeLookupDS!: MskDataSource<MskLookupItem>;

  trackById = (i: number, item: SaleInvoice | undefined) => item?.id ?? i;

  // -----------------------------------------------------------------------------------------------------
  // @ Lifecycle hooks
  // -----------------------------------------------------------------------------------------------------

  /**
   * On init
   */
  ngOnInit(): void {
    this._route.queryParamMap.pipe(takeUntilDestroyed(this._destroyRef)).subscribe((params) => {
      this.unpaidTab.set(params.get('tab') === 'unpaid');
      if (!this.unpaidTab()) {
        afterNextRender(() => this._viewport().checkViewportSize(), { injector: this._injector });
      }
    });
    this.dataSource = new MskDataSource<SaleInvoice>(
      (params) => {
        this._summaryParams = params;
        return this._salesService.getSaleInvoices(params).pipe(tap((res) => this.dataSummery.set(res.data)));
      },
      this.sortData,
      this.search.valueChanges,
      this.filterForm.valueChanges.pipe(startWith(this.filterForm.value)),
    );

    // Subscribe to SalesService changes and update the data source accordingly
    this._salesService.changes$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe((evt) => {
      switch (evt.type) {
        case 'create':
          this.dataSource.refresh();
          this._viewport().scrollToIndex(0, 'auto');
          break;
        case 'update':
          this.dataSource.updateWhere((p) => p.id === evt.item.id, evt.item);
          this._reloadSummary();
          break;
        case 'delete':
          this.dataSource.removeWhere((p) => p.id === evt.id);
          this._reloadSummary();
          break;
      }
    });

    // Set customer collection
    this.customerLookupDS = new MskDataSource<MskLookupItem>(
      (params) => this._customersService.getLookupCustomers(params),
      new MskSort(DefaultCustomersSortData),
    );
    // Set product collection
    this.productLookupDS = new MskDataSource<MskLookupItem>(
      (params) => this._productsService.getLookupProducts(params),
      new MskSort(DefaultProductsSortData),
    );
    // Set paymentType collection
    this.paymentTypeLookupDS = new MskDataSource<MskLookupItem>(
      (params) => this._paymentTypeService.getLookupPaymentTypes(params),
      new MskSort(DefaultPaymentTypeSortData),
    );
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Private methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Re-fetch the totals after a sale is edited or deleted; the row itself is patched in place.
   */
  private _reloadSummary(): void {
    if (!this._summaryParams) return;
    this._salesService
      .getSaleInvoices(this._summaryParams)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((res) => this.dataSummery.set(res.data));
  }
}
