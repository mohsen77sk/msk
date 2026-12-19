import { UnpaidInvoicesResponse, UnpaidPartiesResponse } from './unpaid.types';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable, Subject, map, tap } from 'rxjs';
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
import {
  PurchaseInvoice,
  DefaultPurchasesSortData,
  ICreatePurchaseInvoice,
  IPurchaseInvoiceSummery,
} from './purchases.types';
import { PurchasesCardDetailsComponent } from './card/details/details.component';

@Injectable({ providedIn: 'root' })
export class PurchasesService {
  private _appConfig = inject(MSK_APP_CONFIG);
  private _matDialog = inject(MatDialog);
  private _httpClient = inject(HttpClient);
  private _httpCache = inject(MskHttpCacheService);
  private _translocoService = inject(TranslocoService);

  // Private
  private _cacheKey = '/purchase';
  private _changes = new Subject<MskChangeEvent<PurchaseInvoice>>();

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
  get changes$(): Observable<MskChangeEvent<PurchaseInvoice>> {
    return this._changes.asObservable();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Get purchase invoices
   *
   * @param params
   */
  getPurchaseInvoices(
    params: MskPagingRequest = {
      page: 1,
      pageSize: 10,
      sortBy: `${DefaultPurchasesSortData.active} ${DefaultPurchasesSortData.direction}`,
    },
  ): Observable<MskPageData<PurchaseInvoice, IPurchaseInvoiceSummery>> {
    const cacheKey = this._httpCache.buildCacheKey(this._cacheKey, params);
    return this._httpCache.get(cacheKey, () =>
      this._httpClient
        .get<MskPagingResponse<PurchaseInvoice>>(`${this._appConfig.apiEndpoint}/purchase`, {
          params: convertToMirzaPagingRequest(params),
        })
        .pipe(
          map((response) => {
            return new MskPageData({
              ...response,
              items: response.items.map((item) => new PurchaseInvoice(item)),
              data: response['summary'] as IPurchaseInvoiceSummery,
            });
          }),
        ),
    );
  }

  getUnpaidInvoices(params: Record<string, string | number>): Observable<UnpaidInvoicesResponse> {
    return this._httpClient.get<UnpaidInvoicesResponse>(`${this._appConfig.apiEndpoint}/purchase/unpaid`, { params });
  }

  getUnpaidParties(params: Record<string, string | number>): Observable<UnpaidPartiesResponse> {
    return this._httpClient.get<UnpaidPartiesResponse>(`${this._appConfig.apiEndpoint}/purchase/unpaid/by-vendor`, {
      params,
    });
  }

  /**
   * Get purchase invoice
   *
   * @param id
   */
  getPurchaseInvoice(id: number | string): Observable<PurchaseInvoice> {
    return this._httpClient
      .get<PurchaseInvoice>(`${this._appConfig.apiEndpoint}/purchase/${id}`)
      .pipe(map((response) => new PurchaseInvoice(response)));
  }

  /**
   * Create purchase invoice
   *
   * @param invoice
   */
  createPurchaseInvoice(invoice: ICreatePurchaseInvoice): Observable<PurchaseInvoice> {
    return this._httpClient.post<PurchaseInvoice>(`${this._appConfig.apiEndpoint}/purchase`, invoice).pipe(
      map((response) => new PurchaseInvoice(response)),
      tap((invoice) => this._changes.next({ type: 'create', item: invoice })),
    );
  }

  /**
   * Update purchase invoice
   *
   * @param invoice
   */
  updatePurchaseInvoice(invoice: ICreatePurchaseInvoice): Observable<PurchaseInvoice> {
    return this._httpClient
      .patch<PurchaseInvoice>(`${this._appConfig.apiEndpoint}/purchase/${invoice.id}`, invoice)
      .pipe(
        map((response) => new PurchaseInvoice(response)),
        tap((invoice) => this._changes.next({ type: 'update', item: invoice })),
      );
  }

  /**
   * Delete purchase invoice
   *
   * @param invoice
   */
  deletePurchaseInvoice(invoice: PurchaseInvoice): Observable<boolean> {
    return this._httpClient.delete<boolean>(`${this._appConfig.apiEndpoint}/purchase/${invoice.id}`).pipe(
      map((response) => response),
      tap(() => this._changes.next({ type: 'delete', id: invoice.id })),
    );
  }

  /**
   * Open purchase dialog
   *
   * @param data
   */
  openPurchaseDialog(
    data: MskDialogData<PurchaseInvoice | undefined>,
  ): Observable<MatDialogRef<PurchasesCardDetailsComponent>> {
    const activeLang = this._translocoService.getActiveLang();

    return this._translocoService
      .load(`purchases/${activeLang}`, {
        inlineLoader: scopeLoader(
          (lang: string, root: string) => import(`./${root}/${lang}.json`),
          'i18n',
          'purchases',
        ),
      })
      .pipe(
        map(() =>
          this._matDialog.open(PurchasesCardDetailsComponent, {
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
