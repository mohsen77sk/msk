import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { TestBed } from '@angular/core/testing';
import { of, throwError, Subject } from 'rxjs';
import { SnappfoodMappingsComponent } from './snappfood-mappings.component';
import { SnappfoodService } from './snappfood.service';
import { MappingItem } from './snappfood.types';

const row = (id: number, confidence: 'exact' | 'close' = 'exact'): MappingItem => ({
  externalVariationId: String(id),
  title: `محصول ${id}`,
  categoryTitle: null,
  price: 100,
  status: 'unmapped',
  mirzaProductId: null,
  mirzaProductTitle: null,
  suggestion: { productId: id + 1000, title: `میرزا ${id}`, confidence },
});

describe('Snappfood mappings', () => {
  let api: { mappings: jest.Mock; saveMappings: jest.Mock; createProducts: jest.Mock; refresh: jest.Mock };
  let confirm: jest.Mock;
  beforeEach(() => {
    confirm = jest.fn(() => ({ afterClosed: () => of('confirmed') }));
    api = {
      mappings: jest.fn(() => of({ items: [row(1), row(2, 'close')] })),
      saveMappings: jest.fn(() => of({ updated: 1 })),
      createProducts: jest.fn(),
      refresh: jest.fn(() => of({ products: 0, added: 0, removed: 0 })),
    };
    TestBed.configureTestingModule({
      imports: [SnappfoodMappingsComponent],
      providers: [
        { provide: SnappfoodService, useValue: api },
        { provide: MskConfirmationService, useValue: { open: confirm } },
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRT' },
      ],
    });
  });
  function setup(autoRefresh = false) {
    const fixture = TestBed.createComponent(SnappfoodMappingsComponent);
    fixture.componentRef.setInput('accountId', 'a1');
    fixture.componentRef.setInput('autoRefresh', autoRefresh);
    fixture.detectChanges();
    return fixture;
  }
  it('fetches an empty setup menu once, shows progress, then loads mappings without a refresh loop', () => {
    const pending = new Subject<unknown>();
    api.refresh.mockReturnValue(pending);
    const fixture = setup(true);
    expect(fixture.nativeElement.textContent).toContain('در حال گرفتن منو از اسنپ‌فود…');
    expect(api.mappings).not.toHaveBeenCalled();
    pending.next({ products: 2, added: 2, removed: 0 });
    pending.complete();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(api.refresh).toHaveBeenCalledTimes(1);
    expect(api.mappings).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelectorAll('.sf-mapping')).toHaveLength(2);
  });
  it('does not loop on refresh failure or an empty result and retries refresh explicitly', () => {
    api.refresh.mockReturnValueOnce(throwError(() => ({ code: 'SNAPPFOOD_UNAVAILABLE' })));
    api.mappings.mockReturnValue(of({ items: [] }));
    const fixture = setup(true);
    fixture.detectChanges();
    expect(api.refresh).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (button) => button.textContent?.includes('تلاش دوباره'),
    )!;
    retry.click();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(api.refresh).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.error()).toBe('');
  });
  it('formats integer rial with the app currency unit, Persian digits, and unknown/zero prices', () => {
    const page = setup().componentInstance;
    expect(page.price(1000000)).toContain('۱۰۰,۰۰۰');
    expect(page.price(1000000)).toContain('تومان');
    expect(page.price(0)).toContain('۰');
    expect(page.price(null)).toBe('قیمت نامشخص');
    expect(page.price(1000000)).not.toMatch(/[0-9]/);
  });
  it('keeps rial prices unchanged when rial is the app display unit', () => {
    TestBed.overrideProvider(DEFAULT_CURRENCY_CODE, { useValue: 'IRR' });
    const price = setup().componentInstance.price(1000000);
    expect(price).toContain('۱,۰۰۰,۰۰۰');
    expect(price).toMatch(/ریال|﷼/);
  });
  it('shows save only for drafts and resets the scroll container after bulk actions', () => {
    const fixture = setup();
    const content = document.createElement('main');
    content.className = 'content';
    fixture.nativeElement.parentNode.insertBefore(content, fixture.nativeElement);
    content.append(fixture.nativeElement);
    content.scrollTop = 800;
    expect(fixture.nativeElement.querySelector('.sf-save-bar')).toBeNull();
    fixture.componentInstance.acceptExact();
    fixture.detectChanges();
    expect(content.scrollTop).toBe(0);
    expect(fixture.nativeElement.querySelector('.sf-save-bar')).toBeTruthy();
    content.scrollTop = 500;
    fixture.componentInstance.save();
    fixture.detectChanges();
    expect(content.scrollTop).toBe(0);
    expect(fixture.nativeElement.querySelector('.sf-save-bar')).toBeNull();
    content.remove();
  });
  it('waits for the shared confirmation before creating and respects cancellation', () => {
    const closed = new Subject<string>();
    confirm.mockReturnValue({ afterClosed: () => closed });
    const page = setup().componentInstance;
    page.create();
    expect(api.createProducts).not.toHaveBeenCalled();
    closed.next('cancelled');
    expect(api.createProducts).not.toHaveBeenCalled();
  });
  it('accepts only exact suggestions and persists minimal atomic mapping payloads', () => {
    const page = setup().componentInstance;
    const dirty = jest.spyOn(page.dirtyChange, 'emit');
    page.acceptExact();
    expect(page.edits().size).toBe(1);
    expect(dirty).toHaveBeenLastCalledWith(true);
    page.save();
    expect(api.saveMappings).toHaveBeenCalledWith('a1', [{ externalVariationId: '1', mirzaProductId: 1001 }]);
    expect(page.edits().size).toBe(0);
    expect(dirty).toHaveBeenLastCalledWith(false);
    expect(page.items()[0].status).toBe('mapped');
  });
  it('keeps drafts after a failed save and supports clearing an existing mapping', () => {
    api.mappings.mockReturnValue(
      of({ items: [{ ...row(1), status: 'mapped', mirzaProductId: 10, mirzaProductTitle: 'قبلی' }] }),
    );
    const page = setup().componentInstance;
    page.select(page.items()[0], null);
    api.saveMappings.mockReturnValueOnce(throwError(() => ({ code: 'CONNECTOR_UNAVAILABLE' })));
    page.save();
    expect(page.edits().size).toBe(1);
    expect(page.productId(page.items()[0])).toBeNull();
    page.save();
    expect(api.saveMappings).toHaveBeenLastCalledWith('a1', [{ externalVariationId: '1', mirzaProductId: null }]);
    expect(page.items()[0].mirzaProductId).toBeNull();
  });
  it('renders at most 25 of 300 rows, and retains edits across filters/pages', () => {
    api.mappings.mockReturnValue(of({ items: Array.from({ length: 300 }, (_, i) => row(i)) }));
    const fixture = setup();
    const page = fixture.componentInstance;
    expect(fixture.nativeElement.querySelectorAll('.sf-mapping')).toHaveLength(25);
    page.suggest(page.items()[0]);
    page.page.set(4);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.sf-mapping')).toHaveLength(25);
    page.setFilter('mapped');
    expect(page.filtered()).toHaveLength(1);
    page.setSearch('0');
    expect(page.filtered()[0].externalVariationId).toBe('0');
    expect(page.edits().size).toBe(1);
  });
  it('excludes removed rows from suggestions and bulk creation', () => {
    api.mappings.mockReturnValue(of({ items: [{ ...row(1), status: 'removed' }, row(2, 'close')] }));
    const page = setup().componentInstance;
    page.acceptExact();
    expect(page.edits().size).toBe(0);
    expect(page.remaining().map((item) => item.externalVariationId)).toEqual(['2']);
  });
  it('confirms the full creation count and batches 300 rows into 200 and 100', () => {
    api.mappings.mockReturnValue(of({ items: Array.from({ length: 300 }, (_, i) => row(i)) }));
    api.createProducts.mockImplementation((_id: string, ids: string[]) =>
      of({
        created: ids.map((externalVariationId) => ({
          externalVariationId,
          productId: Number(externalVariationId) + 1,
        })),
        failed: [],
      }),
    );
    const page = setup().componentInstance;
    page.create();
    expect(confirm.mock.calls[0][0].message).toContain('۳۰۰');
    expect(api.createProducts.mock.calls.map((call) => call[1].length)).toEqual([200, 100]);
    expect(page.remaining()).toHaveLength(0);
  });
  it('does not create or refresh over unsaved edits', () => {
    const page = setup().componentInstance;
    page.suggest(page.items()[0]);
    page.create();
    page.refresh();
    expect(api.createProducts).not.toHaveBeenCalled();
    expect(api.refresh).not.toHaveBeenCalled();
  });
  it('reloads mappings skipped by an idempotent create-products retry', () => {
    const page = setup().componentInstance;
    api.createProducts.mockReturnValue(of({ created: [], failed: [] }));
    api.mappings.mockReturnValue(of({ items: [{ ...row(1), status: 'mapped', mirzaProductId: 1001 }] }));
    page.create([page.items()[0]]);
    expect(page.remaining()).toHaveLength(0);
    expect(api.mappings).toHaveBeenCalledTimes(2);
  });
  it('retains only failed or unsent drafts when a later batch fails', () => {
    api.mappings.mockReturnValue(of({ items: Array.from({ length: 501 }, (_, i) => row(i)) }));
    api.saveMappings
      .mockReturnValueOnce(of({ updated: 500 }))
      .mockReturnValueOnce(throwError(() => ({ code: 'CONNECTOR_UNAVAILABLE' })));
    const page = setup().componentInstance;
    page.acceptExact();
    page.save();
    expect(api.saveMappings.mock.calls.map((call) => call[1].length)).toEqual([500, 1]);
    expect(page.edits().size).toBe(1);
  });
});
