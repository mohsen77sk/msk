import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError, TimeoutError } from 'rxjs';
import { AuthService } from '@msk/mirza/shell/core/auth';
import { OfflineStorageService, StoreService } from '@msk/mirza/shell/core/store';
import { SaleInvoice, SalesService } from '@msk/mirza/panel/sales';
import { PosOfflineService, PosOutboxEntry } from './pos-offline.service';

// Only the outbox is under test; avoid importing the sales dialog and its UI dependency graph.
jest.mock('@msk/mirza/panel/sales', () => ({
  SalesService: class {},
  SaleInvoice: class {
    constructor(input: object) {
      Object.assign(this, input);
    }
  },
}));

const payload = {
  total: 10,
  discount: 0,
  saleItems: [{ productId: 1, quantity: 1, total: 10 }],
  paymentTypes: [{ paymentTypeId: 1, value: 10 }],
};
const receipt = new SaleInvoice({
  id: 0,
  number: '',
  ...payload,
  saleItems: [],
  paymentTypes: [],
  tax: 0,
  deliveryFee: 0,
  source: 'pos',
  snappfoodOrderId: null,
});

describe('PosOfflineService', () => {
  let service: PosOfflineService;
  let rows: Map<string, PosOutboxEntry>;
  let sales: { createSale: jest.Mock };
  let storage: { get: jest.Mock; put: jest.Mock; remove: jest.Mock; list: jest.Mock };
  let stores: { currentStore: { id: number; name: string } };
  let auth: { offlineScope: string | null };
  let isOnline: boolean;

  beforeEach(async () => {
    isOnline = false;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: jest
        .fn()
        .mockReturnValueOnce('00000000-0000-4000-8000-000000000001')
        .mockReturnValueOnce('00000000-0000-4000-8000-000000000002'),
    });
    rows = new Map();
    sales = { createSale: jest.fn().mockReturnValue(of(new SaleInvoice({ ...receipt, number: '123' }))) };
    storage = {
      get: jest.fn(async (key) => rows.get(key)),
      put: jest.fn(async (key, value) => {
        rows.set(key, JSON.parse(JSON.stringify(value)));
      }),
      remove: jest.fn(async (key) => {
        rows.delete(key);
      }),
      list: jest.fn(async (prefix) => [...rows].filter(([key]) => key.startsWith(prefix)).map(([, value]) => value)),
    };
    stores = { currentStore: { id: 1, name: 'کافه' } };
    auth = { offlineScope: 'api:10' };
    TestBed.configureTestingModule({
      providers: [
        PosOfflineService,
        { provide: OfflineStorageService, useValue: storage },
        { provide: SalesService, useValue: sales },
        { provide: StoreService, useValue: stores },
        { provide: AuthService, useValue: auth },
      ],
    });
    service = TestBed.inject(PosOfflineService);
    await settle();
  });

  afterEach(() => TestBed.resetTestingModule());

  async function settle() {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }

  it('durably accepts offline, with a UUID, timestamp and printable local number', async () => {
    const sale = await service.accept(payload, receipt);
    expect(sale.number).toContain('آفلاین');
    expect(sales.createSale).not.toHaveBeenCalled();
    expect(service.entries()[0]).toMatchObject({
      storeId: 1,
      scope: 'api:10',
      state: 'pending',
      payload: { clientRequestId: expect.any(String), clientCreatedAt: expect.any(String) },
    });
    expect(sale.saleDate).toBeInstanceOf(Date);
  });

  it('persists priced add-ons and replays the same ID-only payload from the outbox', async () => {
    const addonPayload = {
      ...payload,
      saleItems: [{ ...payload.saleItems[0], addons: [{ quickNoteId: 9, quantity: 2 }] }],
    };
    const localReceipt = new SaleInvoice({
      ...receipt,
      saleItems: [
        { ...payload.saleItems[0], addons: [{ quickNoteId: 9, label: 'شیر اضافه', price: 20, quantity: 2 }] },
      ],
    } as unknown as SaleInvoice);
    await service.accept(addonPayload, localReceipt);
    const entry = [...rows.values()][0];
    expect(entry.payload.saleItems[0].addons).toEqual([{ quickNoteId: 9, quantity: 2 }]);
    expect(JSON.stringify(entry)).toContain('شیر اضافه');
    isOnline = true;
    await service.sync();
    expect(sales.createSale).toHaveBeenCalledWith(expect.objectContaining({ saleItems: addonPayload.saleItems }));
    expect(rows.size).toBe(0);
  });

  it('sends online creates with the same durable UUID and removes successful entries', async () => {
    isOnline = true;
    expect((await service.accept(payload, receipt)).number).toBe('123');
    expect(sales.createSale).toHaveBeenCalledWith(
      expect.objectContaining({ clientRequestId: expect.any(String), clientCreatedAt: expect.any(String) }),
    );
    expect(rows.size).toBe(0);
  });

  it.each([new HttpErrorResponse({ status: 0 }), new TimeoutError()])(
    'queues ambiguous transport failures and replays the same UUID',
    async (error) => {
      isOnline = true;
      sales.createSale.mockReturnValueOnce(throwError(() => error));
      await service.accept(payload, receipt);
      const firstPayload = sales.createSale.mock.calls[0][0];
      await service.sync();
      expect(sales.createSale.mock.calls[1][0]).toEqual(firstPayload);
      expect(rows.size).toBe(0);
    },
  );

  it('reuses a restored cart UUID and timestamp across checkout attempts', async () => {
    const restored = { ...payload, clientRequestId: 'restored-uuid', clientCreatedAt: '2026-12-10T10:00:00Z' };
    await service.accept(restored, receipt);
    await service.accept(restored, receipt);
    expect(rows.size).toBe(1);
    isOnline = true;
    await service.sync();
    expect(sales.createSale).toHaveBeenCalledWith(restored);
  });

  it('does not accept online validation errors locally', async () => {
    isOnline = true;
    const error = new HttpErrorResponse({ status: 400 });
    sales.createSale.mockReturnValue(throwError(() => error));
    await expect(service.accept(payload, receipt)).rejects.toBe(error);
    expect(rows.size).toBe(0);
  });

  it('keeps the cart unaccepted when durable storage fails', async () => {
    storage.put.mockRejectedValueOnce(new Error('quota'));
    await expect(service.accept(payload, receipt)).rejects.toThrow('quota');
    expect(sales.createSale).not.toHaveBeenCalled();
  });

  it('sends oldest first, stops on network failure, and retains the remaining queue', async () => {
    await service.accept(payload, receipt);
    await service.accept({ ...payload, total: 20 }, receipt);
    isOnline = true;
    sales.createSale.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    await service.sync();
    expect(sales.createSale).toHaveBeenCalledTimes(1);
    expect(rows.size).toBe(2);
    await service.sync();
    expect(sales.createSale.mock.calls.map(([body]) => body.total)).toEqual([10, 10, 20]);
    expect(rows.size).toBe(0);
  });

  it('marks 4xx failed, skips automatic retries, and supports explicit retry', async () => {
    await service.accept(payload, receipt);
    isOnline = true;
    sales.createSale.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'کالا حذف شده' } })),
    );
    await service.sync();
    expect(service.entries()[0]).toMatchObject({ state: 'failed', error: 'کالا حذف شده' });
    await service.sync();
    expect(sales.createSale).toHaveBeenCalledTimes(1);
    await service.retry(service.entries()[0].id);
    expect(rows.size).toBe(0);
  });

  it('does not send another store or user queue, and resumes on returning', async () => {
    await service.accept(payload, receipt);
    isOnline = true;
    stores.currentStore = { id: 2, name: 'دوم' };
    await service.sync();
    expect(service.entries()).toEqual([]);
    stores.currentStore = { id: 1, name: 'کافه' };
    auth.offlineScope = 'api:11';
    await service.sync();
    expect(sales.createSale).not.toHaveBeenCalled();
    auth.offlineScope = 'api:10';
    await service.sync();
    expect(rows.size).toBe(0);
  });

  it('only deletes failed entries', async () => {
    await service.accept(payload, receipt);
    const id = service.entries()[0].id;
    await service.deleteFailed(id);
    expect(rows.size).toBe(1);
    isOnline = true;
    sales.createSale.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    await service.sync();
    await service.deleteFailed(id);
    expect(rows.size).toBe(0);
  });

  it('resumes a persisted queue on service startup', async () => {
    await service.accept(payload, receipt);
    TestBed.resetTestingModule();
    isOnline = true;
    TestBed.configureTestingModule({
      providers: [
        PosOfflineService,
        { provide: OfflineStorageService, useValue: storage },
        { provide: SalesService, useValue: sales },
        { provide: StoreService, useValue: stores },
        { provide: AuthService, useValue: auth },
      ],
    });
    TestBed.inject(PosOfflineService);
    await settle();
    expect(rows.size).toBe(0);
  });
});
