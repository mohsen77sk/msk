import { ProductImportDuplicate, ProductImportResult } from './product-import.types';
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
  MskLookupItem,
  MskDialogData,
} from '@msk/shared/data-access';
import { Product, DefaultProductsSortData, ICreateProduct, ProductRecipe } from './products.types';
import { ProductCardDetailsComponent } from './card/details/details.component';

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private _appConfig = inject(MSK_APP_CONFIG);
  private _matDialog = inject(MatDialog);
  private _httpClient = inject(HttpClient);
  private _httpCache = inject(MskHttpCacheService);
  private _translocoService = inject(TranslocoService);

  // Private
  private _cacheKey = '/product';
  private _changes = new Subject<MskChangeEvent<Product>>();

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
  downloadImportTemplate(): Observable<Blob> {
    return this._httpClient.get(`${this._appConfig.apiEndpoint}/product/import/template`, { responseType: 'blob' });
  }

  importProducts(file: File, dryRun: boolean, onDuplicate: ProductImportDuplicate): Observable<ProductImportResult> {
    const body = new FormData();
    body.append('file', file);
    return this._httpClient.post<ProductImportResult>(`${this._appConfig.apiEndpoint}/product/import`, body, {
      params: { dryRun, onDuplicate },
    }).pipe(tap(() => {
      if (!dryRun) {
        this._httpCache.invalidatePrefix(this._cacheKey);
        this._httpCache.invalidatePrefix('/category');
      }
    }));
  }

  get changes$(): Observable<MskChangeEvent<Product>> {
    return this._changes.asObservable();
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Public methods
  // -----------------------------------------------------------------------------------------------------

  /**
   * Get products
   *
   * @param params
   */
  getProducts(
    params: MskPagingRequest = {
      page: 1,
      pageSize: 10,
      sortBy: `${DefaultProductsSortData.active} ${DefaultProductsSortData.direction}`,
    },
  ): Observable<MskPageData<Product>> {
    const cacheKey = this._httpCache.buildCacheKey(this._cacheKey, params);
    return this._httpCache.get(cacheKey, () =>
      this._httpClient
        .get<MskPagingResponse<Product>>(`${this._appConfig.apiEndpoint}/product`, {
          params: convertToMirzaPagingRequest(params),
        })
        .pipe(
          map((response) => {
            return new MskPageData({
              ...response,
              items: response.items.map((item) => new Product(item)),
            });
          }),
        ),
    );
  }

  /**
   * Get lookup products
   */
  getLookupProducts(
    params: MskPagingRequest = {
      page: 1,
      pageSize: 10,
      sortBy: `${DefaultProductsSortData.active} ${DefaultProductsSortData.direction}`,
    },
  ): Observable<MskPageData<MskLookupItem>> {
    return this.getProducts(params).pipe(
      map((response) => {
        return {
          ...response,
          items: response.items.map((item) => ({ id: item.id, name: item.name }) as MskLookupItem),
        };
      }),
    );
  }

  /**
   * Get product
   *
   * @param id
   */
  getProduct(id: number | string): Observable<Product> {
    return this._httpClient
      .get<Product>(`${this._appConfig.apiEndpoint}/product/${id}`)
      .pipe(map((response) => new Product(response)));
  }

  /**
   * Get product recipe with ingredient costs
   *
   * @param id
   */
  getProductRecipe(id: number | string): Observable<ProductRecipe> {
    return this._httpClient.get<ProductRecipe>(`${this._appConfig.apiEndpoint}/product/${id}/recipe`);
  }

  /**
   * Create product
   *
   * @param product
   */
  createProduct(product: ICreateProduct): Observable<Product> {
    return this._httpClient.post<Product>(`${this._appConfig.apiEndpoint}/product`, product).pipe(
      map((response) => new Product(response)),
      tap((product) => this._changes.next({ type: 'create', item: product })),
    );
  }

  /**
   * Update product
   *
   * @param product
   */
  updateProduct(product: ICreateProduct): Observable<Product> {
    return this._httpClient.patch<Product>(`${this._appConfig.apiEndpoint}/product/${product.id}`, product).pipe(
      map((response) => new Product(response)),
      tap((product) => this._changes.next({ type: 'update', item: product })),
    );
  }

  /**
   * Delete product
   *
   * @param product
   */
  deleteProduct(product: Product): Observable<boolean> {
    return this._httpClient.delete<boolean>(`${this._appConfig.apiEndpoint}/product/${product.id}`).pipe(
      map((response) => response),
      tap(() => this._changes.next({ type: 'delete', id: product.id })),
    );
  }

  /**
   * Open product dialog
   *
   * @param data
   */
  openProductDialog(data: MskDialogData<Product | undefined>): Observable<MatDialogRef<ProductCardDetailsComponent>> {
    const activeLang = this._translocoService.getActiveLang();

    return this._translocoService
      .load(`products/${activeLang}`, {
        inlineLoader: scopeLoader((lang: string, root: string) => import(`./${root}/${lang}.json`), 'i18n', 'products'),
      })
      .pipe(
        map(() =>
          this._matDialog.open(ProductCardDetailsComponent, {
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
