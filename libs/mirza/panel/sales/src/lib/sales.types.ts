import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { MskSortable } from '@msk/shared/data-access';
import { Customer } from '@msk/mirza/panel/customers';
import { Product, ProductItem } from '@msk/mirza/panel/products';
import { PaymentType, PaymentTypeDetail } from '@msk/mirza/panel/payment-types';
import { User } from '@msk/mirza/shell/core/user';

export const DefaultSalesSortData: MskSortable = { active: 'number', direction: 'desc' };

/**
 * Where a sale was created. Set once by the server; a client may only send 'manual' or 'pos'.
 */
export type SaleSource = 'manual' | 'pos' | 'snappfood';

/**
 * A sale line as stored: the same product can be on several lines with different notes
 */
export interface SaleItemAddon {
  quickNoteId: number;
  label: string;
  price: number;
  quantity: number;
}

/** Notes without the add-on labels already rendered in their own priced rows. */
export function saleItemPlainNote(item: { note?: string | null; addons?: SaleItemAddon[] | null }): string {
  if (!item.addons?.length) return item.note ?? '';
  const labels = new Set(item.addons.map((addon) => addon.label));
  return (item.note ?? '')
    .split('،')
    .map((part) => part.trim())
    .filter((part) => !labels.has(part))
    .join('، ');
}

export class SaleInvoiceItem extends ProductItem {
  addons?: SaleItemAddon[] | null;
  // Per unit, before the invoice discount; null on sales saved before it was stored
  unitPrice: number | null;
  note: string | null;

  constructor(input: SaleInvoiceItem) {
    super(input);
    this.unitPrice = input.unitPrice ?? null;
    this.note = input.note ?? null;
    this.addons = input.addons?.map((addon) => ({ ...addon })) ?? null;
  }
}

export class SaleInvoice {
  id: number;
  number: string;
  saleDate?: Date;
  paymentTypes: PaymentTypeDetail[];
  saleItems: SaleInvoiceItem[];
  discount: number;
  tax: number;
  deliveryFee: number;
  total: number;
  user?: User;
  customer?: Customer;
  note?: string;
  source: SaleSource;
  // Only on GET /sale/:id, for a sale imported from Snappfood
  snappfoodOrderId: string | null;

  constructor(input: Omit<SaleInvoice, 'title'>) {
    this.id = input.id;
    this.number = input.number;
    this.saleDate = input.saleDate ? new Date(input.saleDate) : undefined;
    this.paymentTypes = input.paymentTypes?.map((pt) => new PaymentTypeDetail(pt));
    this.saleItems = input.saleItems?.map((si) => new SaleInvoiceItem(si));
    this.discount = input.discount;
    this.tax = input.tax;
    this.deliveryFee = input.deliveryFee;
    this.total = input.total;
    this.user = input.user ? new User(input.user) : undefined;
    this.customer = input.customer ? new Customer(input.customer) : undefined;
    this.note = input.note;
    this.source = input.source ?? 'manual';
    this.snappfoodOrderId = input.snappfoodOrderId ?? null;
  }

  get title(): string {
    return this.number + ' - ' + this.saleItems.map((p) => p.product?.name).join('/');
  }
}

export interface ICreateSaleInvoice {
  id: number;
  customerId: number | null;
  saleDate: string;
  paymentTypes: PaymentTypeDetail[];
  saleItems: ICreateSaleItem[];
  discount: number;
  total: number;
  note?: string;
}

export interface ICreateSaleItem {
  addons?: { quickNoteId: number; quantity?: number }[];
  productId: number;
  quantity: number;
  total: number;
  // Omitted = the server stores total / quantity
  unitPrice?: number;
  note?: string;
}

/**
 * New sale without a date (the server uses now), e.g. from the POS
 */
export interface ICreateSale {
  clientRequestId?: string;
  clientCreatedAt?: string;
  // Omitted = 'manual'
  source?: Exclude<SaleSource, 'snappfood'>;
  customerId?: number;
  paymentTypes: { paymentTypeId: number; value: number }[];
  saleItems: ICreateSaleItem[];
  discount: number;
  total: number;
  note?: string;
}

export interface ISalesForm {
  id: FormControl<number | null>;
  customer: FormControl<Customer | null>;
  saleDate: FormControl<Date | null>;
  paymentTypes: FormArray<FormGroup<IPaymentTypeForm>>;
  saleItems: FormArray<FormGroup<ISaleItemForm>>;
  discount: FormControl<number | null>;
  total: FormControl<number | null>;
  note: FormControl<string | null>;
}
export interface IPaymentTypeForm {
  paymentType: FormControl<PaymentType | null>;
  value: FormControl<number | null>;
}
export interface ISaleItemForm {
  addons: FormControl<SaleItemAddon[]>;
  product: FormControl<Product | null>;
  quantity: FormControl<number | null>;
  total: FormControl<number | null>;
  // Kept from the saved line; reset when the product changes
  unitPrice: FormControl<number | null>;
  note: FormControl<string | null>;
}

export interface ISaleInvoiceSummery {
  totalSum: number;
  invoiceTotal: number;
  paidTotal: number;
  unpaidTotal: number;
  giftTotal: number;
  paymentTypes: {
    paymentTypeId?: number;
    paymentTypeName?: string;
    value: number;
  }[];
}
