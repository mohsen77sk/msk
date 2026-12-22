export type SaleDiscountMode = 'amount' | 'percent';

/** Percentages are optional, bounded, and stored with at most one decimal place. */
export function normalizeDiscountPercent(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}
