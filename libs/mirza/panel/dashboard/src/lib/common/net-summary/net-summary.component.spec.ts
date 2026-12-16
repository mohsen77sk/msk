import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { faIR } from 'date-fns/locale';
import { of, Subject, throwError } from 'rxjs';
import { DateRangeFactory } from '@msk/shared/utils/datetime';
import { DashboardNetSummaryComponent } from './net-summary.component';
import { DashboardService } from '../../dashboard.service';
import { DashboardReport } from '../../dashboard.types';

const report: DashboardReport = {
  saleCount: 1,
  totalSum: 100,
  purchaseCount: 1,
  purchaseTotalSum: 200,
  expenseCount: 1,
  expenseTotalSum: 50,
  net: -150,
};

describe('Dashboard net period', () => {
  const service = { getDashboardReport: jest.fn() };

  beforeEach(() => {
    service.getDashboardReport.mockReset().mockReturnValue(of(report));
    TestBed.configureTestingModule({
      imports: [DashboardNetSummaryComponent],
      providers: [
        { provide: DashboardService, useValue: service },
        { provide: MAT_DATE_LOCALE, useValue: faIR },
      ],
    }).overrideComponent(DashboardNetSummaryComponent, { set: { template: '', imports: [] } });
  });

  it('defaults to the same today boundaries as the sales list and retains negative net', () => {
    const fixture = TestBed.createComponent(DashboardNetSummaryComponent);
    fixture.detectChanges();
    const today = DateRangeFactory.fromKey('today', faIR);
    expect(service.getDashboardReport).toHaveBeenCalledWith(today.startDate, today.endDate);
    expect(fixture.componentInstance.summary()).toEqual(report);
    expect(fixture.componentInstance.netMagnitude()).toBe(150);
  });

  it('cancels stale period responses and clears the old totals while loading', () => {
    const oldPeriod = new Subject<DashboardReport>();
    const newPeriod = new Subject<DashboardReport>();
    service.getDashboardReport.mockReturnValueOnce(oldPeriod).mockReturnValueOnce(newPeriod);
    const fixture = TestBed.createComponent(DashboardNetSummaryComponent);
    fixture.detectChanges();
    fixture.componentInstance.changeDateRange('lastMonth');
    const range = DateRangeFactory.fromKey('lastMonth', faIR);
    expect(service.getDashboardReport).toHaveBeenLastCalledWith(range.startDate, range.endDate);
    oldPeriod.next(report);
    expect(fixture.componentInstance.summary()).toBeUndefined();
    newPeriod.next({ ...report, net: 25 });
    expect(fixture.componentInstance.summary()?.net).toBe(25);
  });

  it('shows a failed state and can recover on the next period selection', () => {
    service.getDashboardReport.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(DashboardNetSummaryComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.failed()).toBe(true);
    expect(fixture.componentInstance.summary()).toBeUndefined();
    fixture.componentInstance.changeDateRange('yesterday');
    expect(fixture.componentInstance.failed()).toBe(false);
    expect(fixture.componentInstance.summary()).toEqual(report);
  });
});

describe('Dashboard net display', () => {
  it('shows a visible minus sign and red amount with the Persian Rial formatter', async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardNetSummaryComponent, MskTranslocoTestingModule()],
      providers: [
        { provide: DashboardService, useValue: { getDashboardReport: () => of(report) } },
        { provide: MAT_DATE_LOCALE, useValue: faIR },
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRR' },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(DashboardNetSummaryComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.text-red-600')?.textContent).toContain('−150');
  });
});
