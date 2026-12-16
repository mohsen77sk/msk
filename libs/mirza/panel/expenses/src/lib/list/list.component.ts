import { Component, DestroyRef, OnInit, ViewEncapsulation, inject, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { map, startWith, tap } from 'rxjs';
import { MskDateRange } from '@msk/shared/utils/datetime';
import { MskFilterDateComponent } from '@msk/shared/ui/filter-date';
import { MskFilterMenuComponent } from '@msk/shared/ui/filter-menu';
import { RouterLink, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ScrollingModule, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatInputModule } from '@angular/material/input';
import { MatRippleModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { MskDateTimePipe } from '@msk/shared/pipes/date-time';
import { MskEmptyStateComponent } from '@msk/shared/ui/empty-state';
import { MskSortMenuComponent, SortMenuItem } from '@msk/shared/ui/sort-menu';
import { MskDataSource, MskLookupItem, MskSort } from '@msk/shared/data-access';
import { MskFabExtendedCollapseDirective } from '@msk/shared/directives/fab-extended-collapse';
import { DefaultExpenseCategorySortData, DefaultExpenseSortData, Expense, ExpenseSummary } from '../expenses.types';
import { ExpensesService } from '../expenses.service';

@Component({
  selector: 'mz-expenses-list',
  templateUrl: './list.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [
    DecimalPipe,
    MskFilterDateComponent,
    MskFilterMenuComponent,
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
    TranslocoPipe,
    MskCurrencyPipe,
    MskDateTimePipe,
    MskSortMenuComponent,
    MskEmptyStateComponent,
    MskFabExtendedCollapseDirective,
  ],
})
export class ExpensesListComponent implements OnInit {
  private _destroyRef = inject(DestroyRef);
  private _expensesService = inject(ExpensesService);
  private _viewport = viewChild.required(CdkVirtualScrollViewport);

  dataSource!: MskDataSource<Expense>;
  summary = signal<ExpenseSummary | undefined>(undefined);
  filterForm = new FormGroup({
    dateRange: new FormControl<MskDateRange | null>(null),
    categoryId: new FormControl<number | null>(null),
  });
  categoryLookupDS = new MskDataSource<MskLookupItem>(
    (params) =>
      this._expensesService.getExpenseCategories(params).pipe(
        map((response) => ({
          ...response,
          items: response.items.map((category) => ({
            id: category.id,
            code: String(category.id),
            name: category.name,
          })),
        })),
      ),
    new MskSort(DefaultExpenseCategorySortData),
  );

  sortItems: SortMenuItem[] = [
    { key: 'date', label: 'expenses.sort.date' },
    { key: 'cost', label: 'expenses.sort.cost' },
    { key: 'createdAt', label: 'expenses.sort.createdAt' },
  ];
  sortData = new MskSort({
    active: DefaultExpenseSortData.active,
    direction: DefaultExpenseSortData.direction,
  });
  search = new FormControl<string>('');

  trackById = (i: number, item: Expense | undefined) => item?.id ?? i;

  // -----------------------------------------------------------------------------------------------------
  // @ Lifecycle hooks
  // -----------------------------------------------------------------------------------------------------

  /**
   * On init
   */
  ngOnInit(): void {
    this.dataSource = new MskDataSource<Expense>(
      (params) => {
        this.summary.set(undefined);
        return this._expensesService.getExpenses(params).pipe(tap((response) => this.summary.set(response.data)));
      },
      this.sortData,
      this.search.valueChanges,
      this.filterForm.valueChanges.pipe(startWith(this.filterForm.value)),
    );

    // Subscribe to expense changes and update the data source accordingly
    this._expensesService.changes$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe((evt) => {
      // Re-fetch rows and totals together: an edit may move a row outside the active filters.
      this.dataSource.refresh();
      if (evt.type === 'create') this._viewport().scrollToIndex(0, 'auto');
    });
  }
}
