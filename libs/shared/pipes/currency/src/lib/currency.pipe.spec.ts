import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MskCurrencyPipe } from './currency.pipe';

const visible = (value: string | null) => value?.replace(/[\u200e\u200f\u2066-\u2069]/g, '');

describe.each(['fa-IR', 'en-US'])('MskCurrencyPipe (%s)', (locale) => {
  let pipe: MskCurrencyPipe;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: locale },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRR' },
      ],
    });
    pipe = TestBed.runInInjectionContext(() => new MskCurrencyPipe());
  });

  describe.each(['IRR', 'IRT'] as const)('%s', (code) => {
    const multiplier = code === 'IRT' ? 10 : 1;
    it.each([
      [125003, '125,003', '12,500'],
      [125003 * 0.1, '12,500', '1,250'],
      [0.1 + 0.2, '0', '0'],
      [12500.3, '12,500', '1,250'],
      [-2500000, '-2,500,000', '-250,000'],
      [0, '0', '0'],
      [125005, '125,005', '12,501'],
      [-125005, '-125,005', '-12,501'],
      [1234567890123.5, '1,234,567,890,124', '123,456,789,012'],
    ])('rounds %s to the configured precision and preserves its sign', (amount, rial, toman) => {
      const expected = code === 'IRT' ? toman : rial;
      const result = pipe.transform(amount, code, false);
      expect(visible(result)?.replace('−', '-')).toBe(expected);
      if (locale === 'fa-IR') expect(result).toMatch(/^\u2066.*\u2069$/);
    });

    it('keeps the configured currency unit separate from the number', () => {
      const result = pipe.transform(-125 * multiplier, code)!;
      expect(visible(result)?.replace('−', '-')).toMatch(/^-.*125/);
      expect(result).toContain(
        code === 'IRT' ? (locale === 'fa-IR' ? 'تومان' : 'IRT') : locale === 'fa-IR' ? 'ریال' : 'IRR',
      );
      if (locale === 'fa-IR') expect(result).toMatch(/^\u2066−125\u2069 /);
    });
  });

  it('converts stored rial to toman exactly once and rounds to whole toman', () => {
    expect(visible(pipe.transform(123, 'IRT', false))).toBe('12');
  });

  it('uses the injected default currency and accepts numeric strings', () => {
    expect(pipe.transform('123.45')).toBe(pipe.transform(123.45, 'IRR'));
  });

  it.each([null, undefined, '', 'invalid', NaN])('returns null for %s', (value) => {
    expect(pipe.transform(value)).toBeNull();
  });
});
