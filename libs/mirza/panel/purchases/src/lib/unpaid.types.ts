export interface UnpaidSummary {
  unpaidTotal: number;
  invoiceCount: number;
  partyCount: number;
}
export interface UnpaidParty {
  id: number | null;
  name: string | null;
}
export interface UnpaidInvoice {
  id: number;
  number: string;
  date: string | null;
  party: UnpaidParty | null;
  total: number;
  paid: number;
  unpaid: number;
  outstanding?: number;
  status?: 'unpaid' | 'partial' | 'paid';
  paymentTypes: { paymentTypeId: number; paymentTypeName: string; value: number }[];
}
export interface UnpaidPartyRow {
  credit?: number;
  party: UnpaidParty;
  unpaidTotal: number;
  invoiceCount: number;
  oldestDate: string | null;
  newestDate: string | null;
}
export interface UnpaidInvoicesResponse {
  items: UnpaidInvoice[];
  total: number;
  page: number;
  pageSize: number;
  summary: UnpaidSummary;
}
export interface UnpaidPartiesResponse {
  items: UnpaidPartyRow[];
  grandTotal: number;
  summary: UnpaidSummary;
}
