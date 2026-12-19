import { Component, inject, ViewEncapsulation } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_SNACK_BAR_DATA,
  MatSnackBarAction,
  MatSnackBarActions,
  MatSnackBarLabel,
} from '@angular/material/snack-bar';
import { provideTranslocoScope, TranslocoDirective } from '@jsverse/transloco';

import * as en from '../i18n/en.json';
import * as fa from '../i18n/fa.json';

@Component({
  host: { class: 'flex' },
  providers: [
    provideTranslocoScope({
      scope: 'serviceWorker',
      loader: { en: () => Promise.resolve(en), fa: () => Promise.resolve(fa) },
    }),
  ],
  selector: 'msk-service-worker-snack-bar',
  templateUrl: './service-worker-snack-bar.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [
    MatIconModule,
    MatButtonModule,
    MatSnackBarAction,
    MatSnackBarActions,
    MatSnackBarLabel,
    TranslocoDirective,
  ],
})
export class MskServiceWorkerSnackBarComponent {
  private readonly _data = inject<{ applyUpdate: () => void }>(MAT_SNACK_BAR_DATA);

  reload(): void {
    this._data.applyUpdate();
  }
}
