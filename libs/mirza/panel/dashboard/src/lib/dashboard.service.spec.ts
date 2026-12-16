import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTestMskAppConfig } from '@msk/shared/utils/app-config';
import { DashboardService } from './dashboard.service';

it('requests all net components in one report with the exact date instants', () => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideTestMskAppConfig()],
  });
  const service = TestBed.inject(DashboardService);
  const http = TestBed.inject(HttpTestingController);
  const from = new Date('2026-12-16T00:00:00+03:30');
  const to = new Date('2026-12-16T23:59:59.999+03:30');
  const report = {
    totalSum: 10,
    saleCount: 1,
    expenseTotalSum: 20,
    expenseCount: 1,
    purchaseTotalSum: 30,
    purchaseCount: 1,
    net: -40,
  };
  const result = jest.fn();
  service.getDashboardReport(from, to).subscribe(result);
  const request = http.expectOne((req) => req.url === '/reports/dashboard');
  expect(request.request.params.get('dateFrom')).toBe('2026-12-15T20:30:00.000Z');
  expect(request.request.params.get('dateTo')).toBe('2026-12-16T20:29:59.999Z');
  request.flush(report);
  expect(result).toHaveBeenCalledWith(report);
  http.verify();
});
