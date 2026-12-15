import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { Customer } from '@msk/mirza/panel/customers';
import { Product } from '@msk/mirza/panel/products';
import { PosOfflineService } from './pos-offline.service';
import { PosQueueComponent } from './pos-queue.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { MskHttpErrorResponse } from '@msk/shared/data-access';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { StoreService } from '@msk/mirza/shell/core/store';
import { SaleInvoice, SaleReceiptPrinter } from '@msk/mirza/panel/sales';
import { catchError, EMPTY, finalize, forkJoin, from } from 'rxjs';
import { PosService } from './pos.service';
import { PosCartStore } from './pos-cart.store';
import { PosCatalog } from './pos.types';
import { PosProductsComponent } from './products/pos-products.component';
import { PosCartComponent } from './cart/pos-cart.component';
import { PosCustomerComponent } from './customer/pos-customer.component';
import { PosPayComponent } from './pay/pos-pay.component';

const SALE_SNACKBAR_DURATION = 8000;

@Component({
  selector: 'mz-pos',
  templateUrl: './pos.component.html',
  styleUrl: './pos.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PosCartStore],
  imports: [
    RouterLink,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    TranslocoDirective,
    PosProductsComponent,
    PosCartComponent,
    PosCustomerComponent,
    PosPayComponent,
  ],
})
export class PosComponent {
  private _destroyRef = inject(DestroyRef);
  private _elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private _posService = inject(PosService);
  readonly offline = inject(PosOfflineService);
  private _dialog = inject(MatDialog);
  private _receiptPrinter = inject(SaleReceiptPrinter);
  private _storeService = inject(StoreService);
  private _matSnackBar = inject(MatSnackBar);
  private _mskSnackbarService = inject(MskSnackbarService);
  private _translocoService = inject(TranslocoService);
  readonly cart = inject(PosCartStore);

  readonly storeName = this._storeService.currentStore?.name ?? '';
  readonly catalog = signal<PosCatalog | null>(null);
  // Which quick notes a cart line gets
  readonly categoryIdByProduct = computed(
    () => new Map((this.catalog()?.products ?? []).map((product) => [product.id, product.categoryId] as const)),
  );
  readonly loadError = signal('');
  readonly showShortcuts = signal(false);

  private _products = viewChild(PosProductsComponent);

  /**
   * Constructor
   */
  constructor() {
    this.load();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Catalog and payment types, once per visit
   */
  load(): void {
    this.loadError.set('');
    forkJoin([this._posService.getCatalog(), this._posService.getPaymentTypes()])
      .pipe(
        catchError((response: MskHttpErrorResponse) => {
          this.loadError.set(response.error?.message || this._translocoService.translate('pos.errors.load-failed'));
          return EMPTY;
        }),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe(([catalog, paymentTypes]) => {
        this.cart.setPaymentTypes(paymentTypes);
        this.catalog.set(catalog);
      });
  }

  showQueue(): void {
    this._dialog.open(PosQueueComponent, { width: '560px', maxWidth: '95vw', direction: 'rtl' });
  }

  focusInput(): void {
    this._products()?.focus();
  }

  /**
   * Back to the code input after a click on a card, line, chip or button of the POS. Not on touch
   * screens, where focusing the input would pop up the on-screen keyboard.
   * @param event
   */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if ((event as PointerEvent).pointerType === 'touch') return;
    const target = event.target as HTMLElement | null;
    if (!target || !this._elementRef.nativeElement.contains(target)) return;
    if (target.closest('input, textarea, form, [data-pos-keep-focus]')) return;
    if (target.closest('button, a')) this.focusInput();
  }

  /**
   * POST /sale
   */
  submit(): void {
    if (!this.cart.canSubmit()) return;

    const payload = this.cart.preparePayload();
    this.cart.submitting.set(true);
    const products = new Map(this.catalog()?.products.map((product) => [product.id, product]));
    const receipt = new SaleInvoice({
      id: 0,
      number: '',
      source: 'pos',
      snappfoodOrderId: null,
      total: payload.total,
      discount: payload.discount,
      tax: 0,
      deliveryFee: 0,
      note: payload.note,
      customer: this.cart.customer() as Customer | undefined,
      saleItems: payload.saleItems.map((item, index) => ({
        ...item,
        addons: this.cart.lines()[index].addons ?? [],
        unitPrice: item.unitPrice ?? null,
        note: item.note ?? null,
        // The receipt needs only these catalog fields; retain the cart's name even if the product disappeared.
        product: {
          id: item.productId,
          name: this.cart.lines()[index].name,
          unit: products.get(item.productId)?.unit,
        } as Product,
      })),
      paymentTypes: payload.paymentTypes.map((payment) => ({
        ...payment,
        paymentType: this.cart.paymentTypes().find((type) => type.id === payment.paymentTypeId),
      })),
    });
    from(this.offline.accept(payload, receipt))
      .pipe(
        finalize(() => this.cart.submitting.set(false)),
        catchError((response: MskHttpErrorResponse) => {
          this._mskSnackbarService.error(
            response.error?.message || response.message || this._translocoService.translate('pos.errors.save-failed'),
          );
          return EMPTY;
        }),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((sale) => {
        this.cart.clear();
        this._products()?.clearSearch();
        this.focusInput();
        this._showSaved(sale);
      });
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Private methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Snackbar with a print action; printing runs inside the click so the popup is allowed
   * @param sale
   */
  private _showSaved(sale: SaleInvoice): void {
    this._matSnackBar
      .open(
        this._translocoService.translate('pos.sale-saved', { number: sale.number }),
        this._translocoService.translate('pos.print'),
        { duration: SALE_SNACKBAR_DURATION },
      )
      .onAction()
      .subscribe(() => {
        const printed = this._receiptPrinter.print(
          sale,
          this._storeService.currentStore,
          this._translocoService.translate('pos.print-title', { number: sale.number }),
        );
        if (!printed) {
          this._mskSnackbarService.error(this._translocoService.translate('pos.errors.print-blocked'));
        }
        this.focusInput();
      });
  }
}
