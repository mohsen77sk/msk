import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  MESSAGE_LINK_PATTERN,
  MessageAudience,
  MessageCampaign,
  MessageRule,
  MessageStore,
  OwnerMessagesService,
  provideMessagesTranslations,
  StoreStage,
} from '@msk/mirza/shell/core/notifications';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { finalize, forkJoin } from 'rxjs';

@Component({
  selector: 'mz-admin-messages',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTabsModule,
    TranslocoDirective,
  ],
  providers: [provideMessagesTranslations()],
  templateUrl: './admin-messages.component.html',
  styleUrl: './messages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMessagesComponent {
  private readonly service = inject(OwnerMessagesService);
  private readonly i18n = inject(TranslocoService);
  private readonly confirm = inject(MskConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly stores = signal<MessageStore[]>([]);
  readonly rules = signal<MessageRule[]>([]);
  readonly history = signal<MessageCampaign[]>([]);
  readonly historyTotal = signal(0);
  readonly historyPage = signal(1);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly previewCount = signal<number | null>(null);
  readonly tab = signal(0);
  readonly stages: StoreStage[] = ['no_products', 'no_sale', 'active', 'inactive'];
  readonly linkPattern = MESSAGE_LINK_PATTERN;
  kind: MessageAudience['kind'] = 'selected';
  selected: number[] = [];
  stage: StoreStage = 'no_products';
  title = '';
  body = '';
  link = '';
  search = '';
  private previewVersion = 0;
  constructor() {
    this.load();
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      stores: this.service.adminStores(),
      rules: this.service.rules(),
      history: this.service.history(this.historyPage()),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.stores.set(result.stores);
          this.rules.set(result.rules);
          this.history.set(result.history.items);
          this.historyTotal.set(result.history.total);
        },
        error: () => this.error.set('error'),
      });
  }
  filteredStores() {
    const normalize = (s: string) => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLocaleLowerCase();
    return this.stores().filter((s) => normalize(s.name).includes(normalize(this.search)));
  }
  date(value: string | null) {
    return value
      ? new Intl.DateTimeFormat(this.i18n.getActiveLang() === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US-u-ca-persian', {
          dateStyle: 'medium',
          timeZone: 'Asia/Tehran',
        }).format(new Date(value))
      : '—';
  }
  audience(): MessageAudience {
    return {
      kind: this.kind,
      ...(this.kind === 'selected'
        ? { storeIds: [...this.selected] }
        : this.kind === 'stage'
          ? { stage: this.stage }
          : {}),
    };
  }
  invalidate() {
    this.previewVersion++;
    this.previewCount.set(null);
    this.notice.set('');
  }
  preview() {
    const version = ++this.previewVersion;
    this.busy.set(true);
    this.error.set('');
    this.service
      .preview(this.audience())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: ({ count }) => {
          if (version === this.previewVersion) this.previewCount.set(count);
        },
        error: () => this.error.set('error'),
      });
  }
  send() {
    const count = this.previewCount();
    if (!count || this.busy()) return;
    const payload = {
      ...this.audience(),
      title: this.title,
      body: this.body,
      link: this.link || null,
      expectedCount: count,
    };
    this.busy.set(true);
    this.confirm
      .open({
        title: this.i18n.translate('messages.confirmTitle'),
        message: this.i18n.translate('messages.confirmCount', { count }),
        actions: {
          confirm: { label: this.i18n.translate('messages.send') },
          cancel: { label: this.i18n.translate('messages.cancel') },
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result !== 'confirmed') {
          this.busy.set(false);
          return;
        }
        this.service
          .send(payload)
          .pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.busy.set(false)),
          )
          .subscribe({
            next: () => {
              this.invalidate();
              this.title = '';
              this.body = '';
              this.link = '';
              this.notice.set('sent');
              this.load();
            },
            error: () => {
              this.invalidate();
              this.error.set('sendFailed');
            },
          });
      });
  }
  messageStore(store: MessageStore) {
    this.kind = 'selected';
    this.selected = [store.id];
    this.tab.set(0);
    this.invalidate();
  }
  saveRule(rule: MessageRule) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.service
      .updateRule(rule)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (saved) => {
          this.rules.update((rules) => rules.map((r) => (r.key === saved.key ? saved : r)));
          this.notice.set('saved');
        },
        error: () => this.error.set('error'),
      });
  }
  historyGo(page: number) {
    this.historyPage.set(page);
    this.load();
  }
}
