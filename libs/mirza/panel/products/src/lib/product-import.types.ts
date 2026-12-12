export type ProductImportDuplicate = 'skip' | 'updatePrice';
export interface ProductImportResult {
  summary: { total: number; create: number; updatePrice: number; skip: number; error: number; newCategories: number };
  rows: { row: number; name: string; category: string; price: number | null;
    action: 'create' | 'updatePrice' | 'skip' | 'error'; errors: string[] }[];
}
