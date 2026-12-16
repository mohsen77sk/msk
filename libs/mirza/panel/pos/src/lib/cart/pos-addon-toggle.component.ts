import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MskCurrencyPipe } from '@msk/shared/pipes/currency';

/** Compact toggle for both free notes and priced add-ons; cart semantics stay with the caller. */
@Component({
  selector: 'mz-pos-addon-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MskCurrencyPipe],
  host: { class: 'min-w-0 max-w-full' },
  template: `
    <button
      type="button"
      matButton="outlined"
      class="mz-pos-addon-toggle"
      [attr.aria-pressed]="selected()"
      (click)="toggled.emit()"
    >
      <span class="flex flex-wrap items-center justify-center gap-2">
        <span dir="auto" class="break-words">{{ label() }}</span>
        @if (price() > 0) {
          <span class="border-s ps-2">{{ price() | mskCurrency }}</span>
        }
      </span>
    </button>
  `,
})
export class PosAddonToggleComponent {
  readonly label = input.required<string>();
  readonly price = input(0);
  readonly selected = input(false);
  readonly toggled = output<void>();
}
