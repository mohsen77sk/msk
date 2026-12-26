import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatBadgeModule } from '@angular/material/badge';
import { TranslocoDirective } from '@jsverse/transloco';
import { OwnerMessagesService, provideMessagesTranslations } from '@msk/mirza/shell/core/notifications';

@Component({
  selector: 'mz-messages-bell',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatBadgeModule, TranslocoDirective],
  providers: [provideMessagesTranslations()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<a
    *transloco="let t"
    matIconButton
    routerLink="/panel/messages"
    [attr.aria-label]="t('messages.inbox') + ' (' + messages.unread() + ')'"
  >
    <mat-icon
      [matBadge]="messages.unread() > 99 ? '99+' : messages.unread()"
      [matBadgeHidden]="messages.unread() === 0"
      matBadgeSize="small"
      >notifications</mat-icon
    >
  </a>`,
})
export class MessagesBellComponent {
  readonly messages = inject(OwnerMessagesService);
}
