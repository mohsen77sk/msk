import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MskDatepickerTouchUiDirective } from '@msk/shared/directives/datepicker-touch-ui';
import { finalize } from 'rxjs';
import { earliestResyncDay, persianDigits, selectedGregorianDay, tehranPickerDate } from './snappfood-format';
import { errorMessage } from './snappfood.errors';
import { SnappfoodService } from './snappfood.service';
import type { ResyncDayResult } from './snappfood.types';

@Component({
  selector: 'mz-snappfood-resync-dialog',
  imports: [
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MskDatepickerTouchUiDirective,
  ],
  templateUrl: './snappfood-resync-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SnappfoodResyncDialogComponent {
  private readonly data = inject<{ id: string; initialInstant?: string | null; suggested: boolean }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<SnappfoodResyncDialogComponent>);
  private readonly api = inject(SnappfoodService);
  private readonly destroyRef = inject(DestroyRef);
  readonly refreshed = output<void>();
  readonly suggested = this.data.suggested;
  readonly max = tehranPickerDate(new Date(Date.now()));
  readonly min = earliestResyncDay(this.max);
  readonly selected = signal<Date | null>(
    this.data.initialInstant
      ? tehranPickerDate(new Date(this.data.initialInstant))
      : this.data.initialInstant === null
        ? null
        : this.max,
  );
  readonly valid = computed(() => {
    const date = this.selected();
    return date !== null && date >= this.min && date <= this.max;
  });
  readonly label = computed(() => this.selected()?.toLocaleDateString('fa-IR', { dateStyle: 'long' }) ?? '');
  readonly busy = signal(false);
  readonly result = signal<ResyncDayResult | null>(null);
  readonly error = signal('');
  readonly digits = persianDigits;

  submit() {
    const date = this.selected();
    if (!date || !this.valid() || this.busy() || this.result()) return;
    this.error.set('');
    this.busy.set(true);
    this.ref.disableClose = true;
    this.api
      .resyncDay(this.data.id, selectedGregorianDay(date))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (result) => {
          this.result.set(result);
          this.refreshed.emit();
        },
        error: (error) => this.error.set(errorMessage(error.code)),
      });
  }
}
