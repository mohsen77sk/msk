import { UnpaidInvoicesResponse, UnpaidPartiesResponse } from './unpaid.types';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable, Subject, map, of, tap } from 'rxjs';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { MskHttpCacheService } from '@msk/shared/services/http-cache';
import { scopeLoader } from '@msk/shared/utils/transloco';
import { TranslocoService } from '@jsverse/transloco';
import {
  MskPagingResponse,
  MskPageData,
  MskPagingRequest,
  convertToMirzaPagingRequest,
  MskChangeEvent,
  MskDialogData,
} from '@msk/shared/data-access';
import { SaleInvoice, DefaultSalesSortData, ICreateSale, ICreateSaleInvoice, ISaleInvoiceSummery } from './sales.types';
import { SalesCardDetailsComponent } from './card/details/details.component';

@Injectable({ providedIn: 'root' })
export class SalesService {
  private _appConfig = inject(MSK_APP_CONFIG);
  private _matDialog = inject(MatDialog);
  private _httpClient = inject(HttpClient);
  private _httpCache = inject(MskHttpCacheService);
  private _translocoService = inject(TranslocoService);

  // Private
  private _cacheKey = '/sale';
  private _changes = new Subject<MskChangeEvent<SaleInvoice>>();

  /**
   * Constructor
   */
  constructor() {
    this.changes$
      .pipe(
        tap(() => {
          this._httpCache.invalidatePrefix(this._cacheKey);
        }),
      )
      .subscribe();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Accessors
  // -----------------------------------------------------------------------------------------------------

  /**
   * Stream of CRUD changes for in-place list updates
   */
  get changes$(): Observable<MskChangeEvent<SaleInvoice>> {
    return this._changes.asObservable();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Get sale invoices
   *
   * @param params
   */
  getSaleInvoices(
    params: MskPagingRequest = {
      page: 1,
      pageSize: 10,
      sortBy: `${DefaultSalesSortData.active} ${DefaultSalesSortData.direction}`,
    },
  ): Observable<MskPageData<SaleInvoice, ISaleInvoiceSummery>> {
    const cacheKey = this._httpCache.buildCacheKey(this._cacheKey, params);
    return this._httpCache.get(cacheKey, () =>
      this._httpClient
        .get<MskPagingResponse<SaleInvoice>>(`${this._appConfig.apiEndpoint}/sale`, {
          params: convertToMirzaPagingRequest(params),
        })
        .pipe(
          map((response) => {
            return new MskPageData({
              ...response,
              items: response.items.map((item) => new SaleInvoice(item)),
              data: response['summary'] as ISaleInvoiceSummery,
            });
          }),
        ),
    );
  }

  getUnpaidInvoices(params: Record<string, string | number>): Observable<UnpaidInvoicesResponse> {
    return this._httpClient.get<UnpaidInvoicesResponse>(`${this._appConfig.apiEndpoint}/sale/unpaid`, { params });
  }

  getUnpaidParties(params: Record<string, string | number>): Observable<UnpaidPartiesResponse> {
    return this._httpClient.get<UnpaidPartiesResponse>(`${this._appConfig.apiEndpoint}/sale/unpaid/by-customer`, {
      params,
    });
  }

  /**
   * Get sale invoice
   *
   * @param id
   */
  getSaleInvoice(id: number | string): Observable<SaleInvoice> {
    return this._httpClient
      .get<SaleInvoice>(`${this._appConfig.apiEndpoint}/sale/${id}`)
      .pipe(map((response) => new SaleInvoice(response)));
  }

  /**
   * Whether the local Mellat POS bridge is called (development builds only)
   */
  get isMellatPosBridgeEnabled(): boolean {
    return !this._appConfig.production;
  }

  /**
   * Test local Mellat POS bridge payment in development builds only.
   *
   * @param amount amount to charge on the card reader
   * @param billNumber unique per card-reader transaction
   */
  testDevelopmentMellatPosConnection(amount: number, billNumber: string): Observable<unknown> {
    if (!this.isMellatPosBridgeEnabled) {
      return of(null);
    }

    return this._httpClient.post('http://localhost:5283/Payment', {
      amount,
      billNumber,
      ip: '192.168.1.109',
      port: 1024,
      provider: 'MELLAT',
    });
  }

  /**
   * Create sale invoice
   *
   * @param invoice
   */
  createSaleInvoice(invoice: ICreateSaleInvoice): Observable<SaleInvoice> {
    return this._httpClient.post<SaleInvoice>(`${this._appConfig.apiEndpoint}/sale`, invoice).pipe(
      map((response) => new SaleInvoice(response)),
      tap((invoice) => this._changes.next({ type: 'create', item: invoice })),
    );
  }

  /**
   * Create a sale from a plain payload (POS)
   *
   * @param sale
   */
  createSale(sale: ICreateSale): Observable<SaleInvoice> {
    return this._httpClient.post<SaleInvoice>(`${this._appConfig.apiEndpoint}/sale`, sale).pipe(
      map((response) => new SaleInvoice(response)),
      tap((invoice) => this._changes.next({ type: 'create', item: invoice })),
    );
  }

  /**
   * Update sale invoice
   *
   * @param invoice
   */
  updateSaleInvoice(invoice: ICreateSaleInvoice): Observable<SaleInvoice> {
    return this._httpClient.patch<SaleInvoice>(`${this._appConfig.apiEndpoint}/sale/${invoice.id}`, invoice).pipe(
      map((response) => new SaleInvoice(response)),
      tap((invoice) => this._changes.next({ type: 'update', item: invoice })),
    );
  }

  /**
   * Delete sale invoice
   *
   * @param invoice
   */
  deleteSaleInvoice(invoice: SaleInvoice): Observable<boolean> {
    return this._httpClient.delete<boolean>(`${this._appConfig.apiEndpoint}/sale/${invoice.id}`).pipe(
      map((response) => response),
      tap(() => this._changes.next({ type: 'delete', id: invoice.id })),
    );
  }

  /**
   * Open sale dialog
   *
   * @param data
   */
  openSaleDialog(data: MskDialogData<SaleInvoice | undefined>): Observable<MatDialogRef<SalesCardDetailsComponent>> {
    const activeLang = this._translocoService.getActiveLang();

    return this._translocoService
      .load(`sales/${activeLang}`, {
        inlineLoader: scopeLoader((lang: string, root: string) => import(`./${root}/${lang}.json`), 'i18n', 'sales'),
      })
      .pipe(
        map(() =>
          this._matDialog.open(SalesCardDetailsComponent, {
            autoFocus: data.action() !== 'view',
            disableClose: data.action() !== 'view',
            data: {
              action: data.action,
              item: data.item,
            },
          }),
        ),
      );
  }
}
