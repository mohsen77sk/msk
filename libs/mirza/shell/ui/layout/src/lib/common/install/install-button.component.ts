import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import { InstallUiService } from './install-ui.service';

@Component({
  selector: 'mz-install-button',
  imports: [MatButtonModule, MatIconModule, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (install.state.canInstall()) {
      <button type="button" matButton="outlined" class="mt-4 w-full" (click)="install.install()" *transloco="let t">
        <mat-icon>install_mobile</mat-icon>
        {{ t('install.title') }}
      </button>
    }
  `,
})
export class InstallButtonComponent {
  readonly install = inject(InstallUiService);
}
