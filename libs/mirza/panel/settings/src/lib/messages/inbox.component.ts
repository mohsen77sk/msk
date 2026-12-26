import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  MESSAGE_LINK_PATTERN,
  NotificationsService,
  OwnerMessage,
  OwnerMessagesService,
  provideMessagesTranslations,
} from '@msk/mirza/shell/core/notifications';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  of,
  startWith,
  switchMap,
  tap,
  takeUntil,
  skip,
  finalize,
} from 'rxjs';

@Component({
  selector: 'mz-message-inbox',
  imports: [MatButtonModule, MatIconModule, TranslocoDirective],
  providers: [provideMessagesTranslations()],
  templateUrl: './inbox.component.html',
  styleUrl: './messages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InboxComponent {
  readonly messages = inject(OwnerMessagesService);
  readonly notifications = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pageRequest = new BehaviorSubject(1);
  readonly items = signal<OwnerMessage[]>([]);
  readonly page = signal(1);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly pushError = signal(false);
  constructor() {
    combineLatest([
      this.messages.storeId$.pipe(
        tap(() => {
          this.items.set([]);
          this.total.set(0);
          this.pageRequest.next(1);
        }),
      ),
      this.pageRequest,
      this.messages.changes$.pipe(startWith(undefined)),
    ])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(false);
        }),
        switchMap(([id, page]) =>
          id
            ? this.messages.inbox(page, id).pipe(
                catchError(() => {
                  this.error.set(true);
                  return of(null);
                }),
              )
            : of(null),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (result) {
          this.items.set(result.items);
          this.total.set(result.total);
          this.page.set(result.page);
        }
      });
    const id = Number(this.route.snapshot.queryParamMap.get('message'));
    if (Number.isSafeInteger(id) && id > 0) {
      this.messages
        .message(id)
        .pipe(
          takeUntil(this.messages.storeId$.pipe(skip(1))),
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.busy.set(false)),
        )
        .subscribe({
          next: (message) => this.open(message),
          error: () => this.error.set(true),
        });
    }
  }
  date(value: string) {
    return new Intl.DateTimeFormat(this.i18n.getActiveLang() === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US-u-ca-persian', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(new Date(value));
  }
  go(page: number) {
    this.pageRequest.next(page);
  }
  open(message: OwnerMessage) {
    if (this.busy()) return;
    this.busy.set(true);
    this.messages
      .markRead(message.id)
      .pipe(
        takeUntil(this.messages.storeId$.pipe(skip(1))),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          if (message.link && MESSAGE_LINK_PATTERN.test(message.link)) void this.router.navigateByUrl(message.link);
        },
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }
  readAll() {
    this.busy.set(true);
    this.messages
      .markRead()
      .pipe(
        takeUntil(this.messages.storeId$.pipe(skip(1))),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => this.busy.set(false),
        error: () => {
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }
  async enablePush() {
    this.pushError.set(!(await this.notifications.enablePush()));
  }
}
