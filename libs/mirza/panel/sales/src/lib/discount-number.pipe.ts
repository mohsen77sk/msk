import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/** Localize discount summaries without changing the app-wide currency/input conventions. */
@Pipe({ name: 'mzDiscountNumber' })
export class DiscountNumberPipe implements PipeTransform {
  private readonly _locale = inject(LOCALE_ID);

  transform(value: string | number | null | undefined): string {
    if (value == null) return '';
    if (typeof value === 'number') return new Intl.NumberFormat(this._locale).format(value);
    if (!this._locale.startsWith('fa')) return value;
    return value
      .replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
      .replace(/,/g, '٬')
      .replace(/\./g, '٫');
  }
}
