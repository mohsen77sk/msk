import { UnsavedWorkRegistry } from '@msk/shared/utils/service-worker';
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

  const product = { id: 1, name: 'قهوه', unit: ProductUnit.PIECE, code: 1, categoryId: null, sellPrice: 100 };
  const addon = { id: 9, label: 'شیر اضافه', price: 20 };

  it('protects a non-empty cart from automatic updates and releases it when cleared', () => {
    const store = cart();
    const registry = TestBed.inject(UnsavedWorkRegistry);
    expect(registry.hasUnsavedWork()).toBe(false);
    store.add(product);
    expect(registry.hasUnsavedWork()).toBe(true);
    store.clear();
    expect(registry.hasUnsavedWork()).toBe(false);
  });

  it('prices add-ons per unit, applies discount and sends only IDs and quantities', () => {
    const store = cart();
    store.add(product);
    store.setQuantity(store.lines()[0].id, 2);
    store.toggleAddon(store.lines()[0].id, addon);
    store.discountInput.set(30);
    expect(store.subtotal()).toBe(240);
    expect(store.total()).toBe(210);
    expect(store.toPayload()).toMatchObject({
      total: 210,
      discount: 30,
      saleItems: [{ unitPrice: 100, total: 240, quantity: 2, addons: [{ quickNoteId: 9, quantity: 1 }] }],
    });
    expect(store.toPayload().saleItems[0].addons?.[0]).not.toHaveProperty('price');
    store.toggleAddon(store.lines()[0].id, addon);
    expect(store.subtotal()).toBe(200);
    expect(store.lines()[0].addons).toEqual([]);
  });

  it('keeps add-on snapshots through refresh and preserves the checkout UUID', () => {
    const first = cart();
    first.add(product);
    first.toggleAddon(first.lines()[0].id, addon);
    first.setPaymentTypes([{ id: 2, name: 'نقدی', isDefault: true }]);
    const attempt = first.preparePayload();
    const restored = cart();
    restored.setPaymentTypes([{ id: 2, name: 'نقدی', isDefault: true }]);
    expect(restored.lines()[0].addons).toEqual([{ quickNoteId: 9, label: addon.label, price: 20, quantity: 1 }]);
    expect(restored.preparePayload()).toEqual(attempt);
    restored.toggleAddon(restored.lines()[0].id, addon);
    expect(restored.preparePayload().clientRequestId).not.toBe(attempt.clientRequestId);
  });

  it('keeps plain and priced lines separate and merges only identical selections', () => {
    const store = cart();
    store.add(product);
    const pricedId = store.lines()[0].id;
    store.toggleAddon(pricedId, addon);
    store.add(product);
    expect(store.lines()).toHaveLength(2);
    store.toggleNote(pricedId, 'داغ');
    store.toggleNote(pricedId, 'داغ');
    expect(store.lines()).toHaveLength(2);
    store.toggleAddon(store.lines()[1].id, addon);
    expect(store.lines()).toHaveLength(1);
    expect(store.lines()[0].quantity).toBe(2);
    expect(store.total()).toBe(240);
    store.splitOne(store.lines()[0].id);
    expect(store.lines()).toHaveLength(2);
    expect(store.lines()[0].addons).toEqual(store.lines()[1].addons);
    expect(store.total()).toBe(240);
  });

  it('retains plain-text behavior and restores pre-add-on carts', () => {
    sessionStorage.setItem(
      'mz-pos-cart:1',
      JSON.stringify({
        lines: [{ id: 1, productId: 1, name: 'قهوه', unitPrice: 100, quantity: 1, notes: ['بدون شکر'] }],
      }),
    );
    const store = cart();
    expect(store.total()).toBe(100);
    expect(store.toPayload().saleItems[0]).toMatchObject({ note: 'بدون شکر', total: 100 });
    store.toggleNote(1, 'بدون شکر');
    expect(store.lines()[0].notes).toEqual([]);
    expect(store.toPayload().saleItems[0].addons).toBeUndefined();
  });

  it('persists a cleared cart immediately after acceptance', () => {
    const first = cart();
    first.add({ id: 1, name: 'قهوه', unit: ProductUnit.PIECE, code: 1, categoryId: null, sellPrice: 100 });
    first.preparePayload();
    first.clear();
    expect(cart().lines()).toEqual([]);
  });
});
