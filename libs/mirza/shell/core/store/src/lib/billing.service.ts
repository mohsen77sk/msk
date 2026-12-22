import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { tap } from 'rxjs';
import { StoreService } from './store.service';

export type BillingPlan = 'monthly' | 'yearly';
export interface BillingStatus {
  plan: BillingPlan | 'complimentary' | null;
  endsAt: string | null;
  daysLeft: number | null;
  state: 'trial' | 'active' | 'grace' | 'expired' | 'complimentary';
  plans: { id: BillingPlan; months: number; amountRial: number; compareAtRial?: number }[];
}
export interface SubscriptionPayment {
  id: number;
  storeId: number;
  plan: BillingPlan;
  amountRial: number;
  status: 'pending' | 'paid' | 'failed' | 'cancelled';
  refId: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface AdminSubscription extends Omit<BillingStatus, 'plans'> {
  id: number;
  name: string;
}
export interface AdminSubscriptionUpdate {
  plan?: BillingPlan | 'trial' | 'complimentary';
  endsAt?: string | null;
  addDays?: number;
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly stores = inject(StoreService);
  private readonly endpoint = `${inject(MSK_APP_CONFIG).apiEndpoint}/billing`;
  readonly status = signal<BillingStatus | null>(null);

  load() {
    const storeId = this.stores.currentStore?.id;
    return this.http.get<BillingStatus>(`${this.endpoint}/status`).pipe(
      tap((status) => {
        // An old request must not replace the newly selected store's banner.
        if (this.stores.currentStore?.id === storeId) this.status.set(status);
      }),
    );
  }

  adminStores() {
    return this.http.get<AdminSubscription[]>(`${this.endpoint}/admin/stores`);
  }
  updateSubscription(id: number, update: AdminSubscriptionUpdate) {
    return this.http.patch<AdminSubscription>(`${this.endpoint}/admin/stores/${id}`, update);
  }

  history() {
    return this.http.get<SubscriptionPayment[]>(`${this.endpoint}/payments`);
  }
  checkout(plan: BillingPlan) {
    return this.http.post<{ paymentUrl: string }>(`${this.endpoint}/checkout`, { plan });
  }
}
