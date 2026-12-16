import { DEFAULT_CURRENCY_CODE, inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';
import { CURRENCY_BY_CODE, MskAvailableCurrencyCodes } from '@msk/shared/constants';

/**
 * Currency formatting pipe with support for IRT (Toman).
 *
 * Features:
 * - Uses Intl.NumberFormat for locale-aware currency formatting
 * - Supports custom currency configuration (intlCode, fraction, multiplier)
 * - Automatically replaces unsupported currency symbols (e.g., Toman)
 *
 * Usage:
 *   {{ amount | mskCurrency }}
 *   {{ amount | mskCurrency : 'IRT' }}
 *
 * Example output:
 *   125000 | mskCurrency:'IRT'  →  "12,500 تومان"
 *   125000 | mskCurrency:'IRR'  →  "125,000 ریال"
 *
 * Notes:
 * - For IRT (Toman) values, `multiplier` is applied because Intl does not support 'IRT'
 * - For IRR (Rial), Intl symbol (﷼) is safely replaced with translated label
 */
@Pipe({
  standalone: true,
  name: 'mskCurrency',
})
export class MskCurrencyPipe implements PipeTransform {
  private _localeId = inject(LOCALE_ID);
  private _currencyCode = inject(DEFAULT_CURRENCY_CODE) as MskAvailableCurrencyCodes;

  /**
   * Transform
   *
   * @param value A string to format
   * @param format A string to format from value
   * @returns
   */
  transform(
    value: string | number | null | undefined,
    currencyCode?: MskAvailableCurrencyCodes,
    showCode = true,
  ): string | null {
    if (value === '' || value == null || value !== value) return null;

    const amount = typeof value === 'string' ? Number(value) : value;
    if (isNaN(amount)) return null;

    const code = currencyCode ?? this._currencyCode;
    const config = CURRENCY_BY_CODE[code];

    const normalized = config.multiplier ? amount / config.multiplier : amount;

    const intl = new Intl.NumberFormat(this._localeId, {
      style: 'currency',
      numberingSystem: 'latn',
      currency: config.intlCode,
      maximumFractionDigits: config.fraction,
    });

    const parts = intl.formatToParts(normalized);
    const currencyLabel = (label: string) =>
      code === 'IRT' ? (this._localeId.startsWith('fa') ? 'تومان' : 'IRT') : label;

    if (this._localeId === 'fa-IR') {
      const numberPart = parts
        .filter((part) => part.type !== 'currency' && part.type !== 'literal')
        .map((part) => part.value)
        .join('');
      const label = currencyLabel(parts.find((part) => part.type === 'currency')?.value ?? '');
      // Isolate the signed Latin number from the RTL currency label and surrounding text.
      return `\u2066${numberPart}\u2069${showCode ? ` ${label}` : ''}`;
    }

    return parts
      .filter((part) => showCode || part.type !== 'literal')
      .map((part) => (part.type === 'currency' ? (showCode ? currencyLabel(part.value) : '') : part.value))
      .join('')
      .trim();
  }
}
