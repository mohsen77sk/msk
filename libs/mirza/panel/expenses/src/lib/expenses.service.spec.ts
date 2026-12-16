import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { MskHttpCacheService } from '@msk/shared/services/http-cache';
import { provideTestMskAppConfig } from '@msk/shared/utils/app-config';
import { ExpensesService } from './expenses.service';
import { Expense } from './expenses.types';

it('preserves every list filter and maps full-filter totals separately from page rows', () => {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTestMskAppConfig(),
      { provide: MatDialog, useValue: {} },
      { provide: TranslocoService, useValue: {} },
      {
        provide: MskHttpCacheService,
        useValue: {
          buildCacheKey: () => '/expenses',
          get: (_key: string, fetch: () => Observable<unknown>) => fetch(),
        },
      },
    ],
  });
  const service = TestBed.inject(ExpensesService);
  const http = TestBed.inject(HttpTestingController);
  const result = jest.fn();
  service
    .getExpenses({
      page: 2,
      pageSize: 10,
      sortBy: 'date desc',
      categoryId: 4,
      search: 'rent',
      dateFrom: '2026-12-15T20:30:00.000Z',
      dateTo: '2026-12-16T20:29:59.999Z',
    })
    .subscribe(result);
  const request = http.expectOne((req) => req.url === '/expenses');
  expect(request.request.params.get('page')).toBe('2');
  expect(request.request.params.get('categoryId')).toBe('4');
  expect(request.request.params.get('search')).toBe('rent');
  expect(request.request.params.get('dateFrom')).toBe('2026-12-15T20:30:00.000Z');
  expect(request.request.params.get('dateTo')).toBe('2026-12-16T20:29:59.999Z');
  const summary = {
    count: 11,
    totalAmount: 1100,
    categories: [{ categoryId: 4, categoryName: 'Rent', count: 11, totalAmount: 1100 }],
  };
  request.flush({ page: 2, pageSize: 10, total: 11, items: [{ id: 11, cost: 100 }], summary });
  expect(result).toHaveBeenCalledWith(expect.objectContaining({ data: summary, total: 11, pageIndex: 1 }));
  expect(result.mock.calls[0][0].items[0]).toBeInstanceOf(Expense);
  http.verify();
});
