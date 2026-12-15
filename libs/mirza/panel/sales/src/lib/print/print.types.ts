import { SaleInvoice, SaleInvoiceItem, SaleItemAddon, saleItemPlainNote } from '../sales.types';
import { Store } from '@msk/mirza/shell/core/store';
import { PaymentTypeDetail } from '@msk/mirza/panel/payment-types';

export interface PrintDocumentOptions {
  html: string;
  title?: string;
  styles?: string;
  windowFeatures?: string;
  imageLoadTimeoutMs?: number;
}

export class ReceiptPrintData {
  storeName: string;
  storeLogoUrl?: string;
  saleNumber?: string;
  saleDate?: Date;
  customerName?: string;
  customerPhone?: string;
  items: ReceiptPrintItem[];
  subtotal: number;
  discount: number;
  tax: number;
  deliveryFee: number;
  total: number;
  payments: ReceiptPrintPayment[];
  footerText: string;

  constructor(input: SaleInvoice, store: Store | null) {
    this.storeName = store?.name ?? '';
    this.storeLogoUrl = store?.logoUrl;
    this.saleNumber = input?.number;
    this.saleDate = input?.saleDate;
    this.customerName = input.customer?.name;
    this.customerPhone = input.customer?.contactNumber;
    this.items = (input.saleItems ?? []).map((item) => new ReceiptPrintItem(item));
    this.subtotal = this.items.reduce((sum, item) => sum + item.total, 0);
    this.discount = input.discount ?? 0;
    this.tax = input.tax ?? 0;
    this.deliveryFee = input.deliveryFee ?? 0;
    this.total = input.total ?? 0;
    this.payments = (input.paymentTypes ?? []).map((item) => new ReceiptPrintPayment(item));
    this.footerText = store?.receiptFooter?.trim() ?? '';
  }
}

export class ReceiptPrintItem {
  productName: string;
  note?: string;
  addons?: SaleItemAddon[];
  price: number;
  quantity: number;
  unit?: string;
  total: number;

  constructor(input: SaleInvoiceItem) {
    this.productName = input.product?.name ?? '-';
    this.note = saleItemPlainNote(input) || undefined;
    this.addons = input.addons ?? [];
    this.quantity = input.quantity;
    this.unit = input.product?.unit;
    this.total = input.total;
    // The price the line was sold at, not the product's current price
    this.price = input.unitPrice ?? (this.quantity ? this.total / this.quantity : 0);
  }
}

export class ReceiptPrintPayment {
  name: string;
  value: number;

  constructor(input: PaymentTypeDetail) {
    this.name = input.paymentType?.name ?? '-';
    this.value = input.value;
  }
}
