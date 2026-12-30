export type AccountState = 'setup' | 'active' | 'paused' | 'disconnected';
export type SetupStep = 'login' | 'mappings' | 'settings' | 'review';
export interface SnappfoodSettings {
  userId: number | null;
  paymentTypeId: number | null;
  inventoryMode: 'skip' | 'apply' | null;
  importFrom: string | null;
  autoCreateProducts: boolean;
}
export interface SnappfoodAccount {
  id: string;
  label: string;
  usernameMasked: string;
  vendorId: string;
  vendorTitle: string | null;
  state: AccountState;
  settings: SnappfoodSettings;
  counts: { products: number; unmapped: number; failedOrders: number };
  lastSuccessAt: string | null;
  lastError: { code: string; message: string; at: string } | null;
  credentialsValid: boolean;
}
export interface MappingItem {
  externalVariationId: string;
  title: string;
  categoryTitle: string | null;
  price: number | null;
  status: 'unmapped' | 'mapped' | 'removed';
  mirzaProductId: number | null;
  mirzaProductTitle: string | null;
  suggestion: { productId: number; title: string; confidence: 'exact' | 'close' } | null;
}
export interface MappingUpdate {
  externalVariationId: string;
  mirzaProductId: number | null;
}
export interface Vendor {
  id: string;
  title: string;
  code: string;
}
export type FailureReason =
  | 'MIRZA_UNREACHABLE'
  | 'PRODUCT_MAPPING_MISSING'
  | 'SNAPPFOOD_UNAVAILABLE'
  | 'REJECTED_BY_MIRZA'
  | 'SETTINGS_MISSING'
  | 'OTHER';

export type ResyncDayResult =
  | { status: 'done'; fetched: number; imported: number; alreadyImported: number; failed: number }
  | { status: 'running' };

export interface FailedOrder {
  reason?: FailureReason;
  canRetry?: boolean;
  id: number;
  orderCode: string;
  orderedAt: string | null;
  code: string;
  message: string;
  unmappedItems: { externalVariationId: string; title: string }[];
  attempts: number;
  lastAttemptAt: string | null;
}
export interface LookupItem {
  id: number;
  name: string;
}
export type AccountPatch = Partial<Pick<SnappfoodSettings, 'paymentTypeId' | 'inventoryMode' | 'importFrom'>> & {
  label?: string;
};

export const stateLabels: Record<AccountState, string> = {
  setup: 'در حال راه‌اندازی',
  active: 'فعال',
  paused: 'متوقف',
  disconnected: 'قطع‌شده',
};

export function firstOpenStep(account: SnappfoodAccount): SetupStep {
  if (!account.credentialsValid) return 'login';
  if (!account.counts.products || account.counts.unmapped) return 'mappings';
  if (!account.settings.paymentTypeId || !account.settings.userId || !account.settings.inventoryMode) return 'settings';
  return 'review';
}

export function missingStep(missing: string[]): SetupStep {
  if (missing.some((field) => field === 'catalog' || field === 'mappings')) return 'mappings';
  return 'settings';
}

export function localDateTime(date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function validImportDate(value: string, now = Date.now()): boolean {
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time <= now && time >= now - 30 * 86400000;
}
