import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoDirective } from '@jsverse/transloco';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';
import { DateRangeFactory, MskDateRangeKey } from '@msk/shared/utils/datetime';
import { Locale } from 'date-fns';
import { catchError, EMPTY, startWith, switchMap } from 'rxjs';
import { DashboardService } from '../../dashboard.service';
import { DashboardReport } from '../../dashboard.types';

@Component({
  selector: 'mz-net-summary',
  templateUrl: './net-summary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatMenuModule, TranslocoDirective, MskCurrencyPipe],
})
export class DashboardNetSummaryComponent implements OnInit {
  private readonly _service = inject(DashboardService);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _locale = inject(MAT_DATE_LOCALE) as Locale;

  readonly dateRange = new FormControl(DateRangeFactory.fromKey('today', this._locale), { nonNullable: true });
  readonly periods = [
    { key: 'today', label: 'filter-date.today' },
    { key: 'yesterday', label: 'filter-date.yesterday' },
    { key: 'lastWeek', label: 'filter-date.last-week' },
    { key: 'lastMonth', label: 'filter-date.last-month' },
  ] as const;
  readonly summary = signal<DashboardReport | undefined>(undefined);
  readonly failed = signal(false);
  // The shared Persian currency formatter omits minus signs; render the sign explicitly.
  readonly netMagnitude = computed(() => Math.abs(this.summary()?.net ?? 0));

  get periodLabel(): string {
    return this.periods.find((period) => period.key === this.dateRange.value.key)!.label;
  }

  ngOnInit(): void {
    this.dateRange.valueChanges
      .pipe(
        startWith(this.dateRange.value),
        switchMap((range) => {
          this.summary.set(undefined);
          this.failed.set(false);
          return this._service.getDashboardReport(range.startDate!, range.endDate!).pipe(
            catchError(() => {
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((summary) => this.summary.set(summary));
  }

  changeDateRange(key: MskDateRangeKey): void {
    this.dateRange.setValue(DateRangeFactory.fromKey(key, this._locale));
  }
}
