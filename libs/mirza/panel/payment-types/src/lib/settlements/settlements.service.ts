import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { Subject, tap } from 'rxjs';
export type SettlementSide = 'sale' | 'purchase';
export interface SettlementContext {
  side: SettlementSide;
  party: { id: number | null; name: string | null } | null;
  invoiceId?: number;
  amount?: number;
  applyCredit?: boolean;
}
export interface SettlementBody {
  side: SettlementSide;
  customerId?: number | null;
  vendorId?: number | null;
  saleId?: number;
  purchaseId?: number;
  amount: number;
  paymentTypeId: number;
  paidAt: string;
  note?: string;
  reference?: string;
  allocation: 'fifo' | 'manual' | 'none';
  allocations?: { invoiceId: number; amount: number }[];
  clientRequestId?: string;
}
export interface Settlement {
  id: number;
  amount: number;
  unapplied: number;
  paymentTypeId: number;
  paymentTypeName?: string;
  paidAt: string;
  note?: string;
  reference?: string;
  allocatedAmount?: number;
  voidedAt?: string;
  voidReason?: string;
}
export interface SettlementPreview {
  allocations: { invoiceId: number; amount: number; before: number; remaining: number }[];
  unapplied: number;
}
export interface SettlementInvoice {
  id: number;
  number: string;
  outstanding: number;
  unpaid?: number;
}
export interface InvoiceSettlementDetail {
  paid: number;
  outstanding: number;
  status: 'unpaid' | 'partial' | 'paid';
  settlements: Settlement[];
}
export const settlementStatus = { unpaid: 'پرداخت‌نشده', partial: 'بخشی پرداخت‌شده', paid: 'تسویه‌شده' };
export function businessDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function settlementError(error: unknown): string {
  const message = (error as { error?: { message?: unknown } })?.error?.message;
  return typeof message === 'string' && /[\u0600-\u06ff]/.test(message)
    ? message
    : 'ثبت اطلاعات ناموفق بود. ورودی‌ها و اتصال را بررسی و دوباره تلاش کنید.';
}
@Injectable({ providedIn: 'root' })
export class SettlementsService {
  private http = inject(HttpClient);
  private base = inject(MSK_APP_CONFIG).apiEndpoint;
  readonly changes$ = new Subject<void>();
  preview(body: SettlementBody) {
    return this.http.post<SettlementPreview>(`${this.base}/settlements/preview`, body);
  }
  create(body: SettlementBody) {
    return this.http.post<Settlement>(`${this.base}/settlements`, body).pipe(tap(() => this.changes$.next()));
  }
  apply(id: number, body: SettlementBody) {
    return this.http
      .post<Settlement>(`${this.base}/settlements/${id}/apply-credit`, {
        allocation: body.allocation,
        allocations: body.allocations,
      })
      .pipe(tap(() => this.changes$.next()));
  }
  void(id: number, reason: string) {
    return this.http.post(`${this.base}/settlements/${id}/void`, { reason }).pipe(tap(() => this.changes$.next()));
  }
  list(context: SettlementContext, page = 1) {
    return this.http.get<{ items: Settlement[]; total: number }>(`${this.base}/settlements`, {
      params: {
        side: context.side,
        [context.side === 'sale' ? 'customerId' : 'vendorId']: context.party?.id ?? '',
        page,
      },
    });
  }
  invoices(context: SettlementContext, page = 1) {
    return this.http.get<{ items: SettlementInvoice[]; total: number }>(`${this.base}/${context.side}/unpaid`, {
      params: {
        [context.side === 'sale' ? 'customerId' : 'vendorId']: context.party?.id ?? 'null',
        page,
        pageSize: 50,
      },
    });
  }
  detail(side: SettlementSide, id: number) {
    return this.http.get<InvoiceSettlementDetail>(`${this.base}/${side}/${id}`);
  }
}
