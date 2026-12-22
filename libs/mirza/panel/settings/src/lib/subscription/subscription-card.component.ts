import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { BillingService, StoreService } from '@msk/mirza/shell/core/store';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { persianDate, persianDigits } from './subscription-format';

@Component({
  selector: 'mz-subscription-card',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './subscription-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionCardComponent {
  private readonly billing = inject(BillingService);
  readonly date = persianDate;
  readonly digits = persianDigits;
  readonly labels = {
    active: 'فعال',
    complimentary: 'فعال',
    trial: 'آزمایشی',
    grace: 'مهلت تمدید',
    expired: 'منقضی شده',
  };
  readonly plans = { monthly: 'ماهانه', yearly: 'سالانه', complimentary: 'پلن رایگان ویژه' };
  readonly status = toSignal(
    inject(StoreService).currentStore$.pipe(
      map((store) => store?.id),
      distinctUntilChanged(),
      switchMap((id) =>
        id
          ? this.billing.load().pipe(
              catchError(() => of(null)),
              startWith(undefined),
            )
          : of(null),
      ),
    ),
  );
}
