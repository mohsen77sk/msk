import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { BillingService } from '@msk/mirza/shell/core/store';
import { UserService } from '@msk/mirza/shell/core/user';
import { filter, map, startWith } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SubscriptionReportAccessService {
  private readonly billing = inject(BillingService);
  private readonly router = inject(Router);
  private readonly user = toSignal(inject(UserService).user$);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd || event instanceof NavigationStart),
      map((event) => (event instanceof NavigationStart ? event.url : this.router.url)),
      startWith(this.router.getCurrentNavigation()?.finalUrl?.toString() ?? this.router.url),
    ),
  );
  private readonly reportPage = computed(() =>
    /^\/panel\/(dashboard|reports|sales|purchases|expenses)(?:[/?#]|$)/.test(this.url() ?? ''),
  );
  readonly pending = computed(() => this.reportPage() && !this.user()?.isSuperAdmin && !this.billing.status());
  readonly blocked = computed(
    () => this.reportPage() && !this.user()?.isSuperAdmin && this.billing.status()?.state === 'expired',
  );
}
