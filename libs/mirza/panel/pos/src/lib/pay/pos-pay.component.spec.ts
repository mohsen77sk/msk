import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ProductUnit } from '@msk/mirza/panel/products';
import { StoreService } from '@msk/mirza/shell/core/store';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import * as translations from '../i18n/fa.json';
import { PosCartStore } from '../pos-cart.store';
import { PosPayComponent } from './pos-pay.component';

describe('POS percentage discount control', () => {
  let fixture: ComponentFixture<PosPayComponent>;
  let cart: PosCartStore;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PosPayComponent, MskTranslocoTestingModule({ langs: { fa: { pos: translations } } })],
      providers: [
        PosCartStore,
        { provide: StoreService, useValue: { currentStore: { id: 1 } } },
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRT' },
      ],
    }).compileComponents();
    TestBed.inject(TranslocoService).setTranslation({ pos: translations }, 'fa');
    TestBed.inject(TranslocoService).setActiveLang('fa');
    fixture = TestBed.createComponent(PosPayComponent);
    cart = TestBed.inject(PosCartStore);
    cart.add({ id: 1, name: 'قهوه', unit: ProductUnit.PIECE, code: 1, categoryId: null, sellPrice: 4500000 });
    fixture.componentInstance.toggle('discount');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => sessionStorage.clear());

  async function enterPercent(value: string): Promise<HTMLInputElement> {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="number"]');
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return input;
  }

  async function selectPercent(): Promise<void> {
    const toggles: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('mat-button-toggle');
    expect(toggles).toHaveLength(2);
    toggles[1].querySelector('button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('offers one toggle and shows Latin digits, Toman conversion and only the footer payable total', async () => {
    await selectPercent();
    expect(cart.discountMode()).toBe('percent');
    await enterPercent('10');
    const preview: HTMLElement = fixture.nativeElement.querySelector('[aria-live="polite"]');
    const text = preview.textContent!.replace(/[\u2066-\u2069]/g, '');
    expect(text).toContain('10٪ = 45,000 تومان تخفیف');
    expect(text).not.toContain('مبلغ قابل پرداخت');
    expect(fixture.nativeElement.querySelector('.mz-pos-pay-total').textContent).toContain('405,000');
    expect(fixture.nativeElement.textContent.match(/مبلغ قابل پرداخت/g)).toHaveLength(1);
    fixture.componentInstance.toggle('discount');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.mz-pos-pay-link').textContent.replace(/[\u2066-\u2069]/g, ''),
    ).toContain('تخفیف 10٪ (45,000)');
  });

  it('accepts decimal input and visibly clamps even repeated out-of-range entries', async () => {
    await selectPercent();
    await enterPercent('10');
    await enterPercent('10.5');
    expect(cart.discountPercent()).toBe(10.5);
    expect(fixture.nativeElement.querySelector('[aria-live="polite"]').textContent).toContain('10.5٪');
    expect((await enterPercent('101')).value).toBe('100');
    expect((await enterPercent('101')).value).toBe('100');
    expect((await enterPercent('12.56')).value).toBe('12.6');
    await enterPercent('');
    expect(cart.discountPercent()).toBeNull();
    expect(cart.discount()).toBe(0);
  });
});
