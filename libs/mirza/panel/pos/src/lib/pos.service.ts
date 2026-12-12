import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { MskPageData, MskPagingResponse, convertToMirzaPagingRequest } from '@msk/shared/data-access';
import { PaymentType, LockupPaymentTypeSortData } from '@msk/mirza/panel/payment-types';
import { QuickNote } from '@msk/mirza/panel/quick-notes';
import { POS_OFFLINE_READ } from '@msk/mirza/shell/core/store';
import { PosCatalog } from './pos.types';

@Injectable({ providedIn: 'root' })
export class PosService {
  private _appConfig = inject(MSK_APP_CONFIG);
  private _httpClient = inject(HttpClient);

  /** Network first on each visit; every page participates in the store-scoped disk cache. */
  getPaymentTypes(): Observable<PaymentType[]> {
    const page = (index: number) =>
      this._httpClient
        .get<MskPagingResponse<PaymentType>>(`${this._appConfig.apiEndpoint}/payment-types`, {
          context: new HttpContext().set(POS_OFFLINE_READ, true),
          params: convertToMirzaPagingRequest({
            page: index,
            pageSize: 50,
            sortBy: `${LockupPaymentTypeSortData.active} ${LockupPaymentTypeSortData.direction}`,
          }),
        })
        .pipe(
          map(
            (response) => new MskPageData({ ...response, items: response.items.map((item) => new PaymentType(item)) }),
          ),
        );
    return page(1).pipe(
      expand((response) =>
        (response.pageIndex + 1) * 50 < response.total && response.items.length ? page(response.pageIndex + 2) : EMPTY,
      ),
      reduce((all, response) => [...all, ...response.items], [] as PaymentType[]),
    );
  }

  getQuickNotes(): Observable<QuickNote[]> {
    return this._httpClient
      .get<QuickNote[]>(`${this._appConfig.apiEndpoint}/quick-note`, {
        params: { active: 'true' },
        context: new HttpContext().set(POS_OFFLINE_READ, true),
      })
      .pipe(map((notes) => notes.map((note) => new QuickNote(note))));
  }

  getCatalog(): Observable<PosCatalog> {
    return this._httpClient.get<PosCatalog>(`${this._appConfig.apiEndpoint}/product/catalog`, {
      context: new HttpContext().set(POS_OFFLINE_READ, true),
    });
  }
}
