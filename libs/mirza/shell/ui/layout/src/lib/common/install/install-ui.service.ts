import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoService } from '@jsverse/transloco';
import { MskPwaInstallService } from '@msk/shared/utils/service-worker';
import { InstallGuideComponent } from './install-guide.component';

@Injectable({ providedIn: 'root' })
export class InstallUiService {
  readonly state = inject(MskPwaInstallService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  async install(): Promise<void> {
    this.state.dismissInvitation();
    if (this.state.canPrompt()) {
      const result = await this.state.prompt();
      if (result === 'unavailable') {
        this.snackBar.open(this.transloco.translate('install.unavailable'), this.transloco.translate('close'));
      }
    } else if (
      this.state.isIosSafari &&
      !this.state.isInstalled() &&
      !this.dialog.getDialogById('mirza-install-guide')
    ) {
      this.dialog.open(InstallGuideComponent, {
        id: 'mirza-install-guide',
        width: '480px',
        role: 'dialog',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        ariaModal: true,
        ariaLabel: this.transloco.translate('install.title'),
      });
    }
  }
}
