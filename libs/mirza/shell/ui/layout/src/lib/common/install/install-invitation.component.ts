import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarAction, MatSnackBarRef } from '@angular/material/snack-bar';
import { TranslocoDirective } from '@jsverse/transloco';
import { InstallUiService } from './install-ui.service';

@Component({
  selector: 'mz-install-snackbar',
  imports: [MatButtonModule, MatIconModule, MatSnackBarAction, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    button[matIconButton] {
      color: var(--mat-sys-inverse-on-surface);
    }
  `,
  template: `
    <div *transloco="let t" class="flex items-center gap-2">
      <span class="text-body-medium min-w-0 flex-1">{{ t('install.invitation') }}</span>
      <button type="button" matButton matSnackBarAction class="shrink-0" (click)="install.install(); ref.dismiss()">
        {{ t('install.title') }}
      </button>
      <button type="button" matIconButton class="shrink-0" [attr.aria-label]="t('close')" (click)="ref.dismiss()">
        <mat-icon>close</mat-icon>
      </button>
    </div>
  `,
})
export class InstallSnackbarComponent {
  readonly install = inject(InstallUiService);
  readonly ref = inject(MatSnackBarRef<InstallSnackbarComponent>);

  constructor() {
    effect(() => {
      if (!this.install.state.canPrompt()) this.ref.dismiss();
    });
  }
}

/** Lives at the app root so deep links and authentication redirects keep the invitation. */
@Component({ selector: 'mz-install-invitation', template: '', changeDetection: ChangeDetectionStrategy.OnPush })
export class InstallInvitationComponent {
  private readonly install = inject(InstallUiService);
  private readonly snackBar = inject(MatSnackBar);

  constructor() {
    effect(() => {
      const state = this.install.state;
      if (!state.installRequested() || !state.canInstall()) return;
      state.dismissInvitation();
      if (state.canPrompt()) {
        this.snackBar.openFromComponent(InstallSnackbarComponent);
      } else {
        this.install.install();
      }
    });
  }
}
