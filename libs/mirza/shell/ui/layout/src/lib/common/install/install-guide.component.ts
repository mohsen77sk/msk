import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import { MskDialogComponent } from '@msk/shared/ui/dialog';

@Component({
  selector: 'mz-install-guide',
  imports: [MskDialogComponent, MatIconModule, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <msk-dialog *transloco="let t" [title]="t('install.title')">
      <div msk-dialog-content class="flex flex-col gap-4 py-2">
        <p>{{ t('install.ios-intro') }}</p>
        <ol class="flex list-decimal flex-col gap-4 ps-6">
          <li>
            <span class="inline-flex items-center gap-2">
              <mat-icon aria-hidden="true">ios_share</mat-icon>
              {{ t('install.ios-share') }}
            </span>
          </li>
          <li>{{ t('install.ios-home-screen') }}</li>
          <li>{{ t('install.ios-add') }}</li>
        </ol>
        <p class="text-body-medium text-on-surface-variant">{{ t('install.ios-open') }}</p>
      </div>
    </msk-dialog>
  `,
})
export class InstallGuideComponent {}
