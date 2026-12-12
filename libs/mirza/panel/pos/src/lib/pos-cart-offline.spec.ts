import { TestBed } from '@angular/core/testing';
import { StoreService } from '@msk/mirza/shell/core/store';
import { ProductUnit } from '@msk/mirza/panel/products';
import { PosCartStore } from './pos-cart.store';

jest.mock('@msk/mirza/panel/products', () => ({ ProductUnit: { PIECE: 'piece' } }));
jest.mock('@msk/mirza/panel/quick-notes', () => ({
  SALE_LINE_NOTE_MAX_LENGTH: 500,
  joinSaleLineNote: (notes: string[]) => notes.join('، '),
}));

describe('Checkout identity across reloads', () => {
  beforeEach(() => {
    sessionStorage.clear();
    let sequence = 0;
    Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: () => `request-${++sequence}` });
    TestBed.configureTestingModule({ providers: [{ provide: StoreService, useValue: { currentStore: { id: 1 } } }] });
  });

  afterEach(() => sessionStorage.clear());

  const cart = () => TestBed.runInInjectionContext(() => new PosCartStore());

  it('restores the UUID and time for an identical interrupted checkout', () => {
    const first = cart();
    first.add({ id: 1, name: 'قهوه', unit: ProductUnit.PIECE, code: 1, categoryId: null, sellPrice: 100 });
    first.setPaymentTypes([{ id: 2, name: 'نقدی', isDefault: true }]);
    const attempt = first.preparePayload();
    const restored = cart();
    restored.setPaymentTypes([{ id: 2, name: 'نقدی', isDefault: true }]);
    expect(restored.preparePayload()).toEqual(attempt);
    restored.changeQuantity(restored.lines()[0].id, 1);
    expect(restored.preparePayload().clientRequestId).not.toBe(attempt.clientRequestId);
  });

  it('persists a cleared cart immediately after acceptance', () => {
    const first = cart();
    first.add({ id: 1, name: 'قهوه', unit: ProductUnit.PIECE, code: 1, categoryId: null, sellPrice: 100 });
    first.preparePayload();
    first.clear();
    expect(cart().lines()).toEqual([]);
  });
});
