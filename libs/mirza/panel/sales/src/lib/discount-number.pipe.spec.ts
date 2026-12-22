import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DiscountNumberPipe } from './discount-number.pipe';

describe('Discount summary numbers', () => {
  it.each([
    ['fa-IR', '۱۲٫۵', '۴۵٬۰۰۰ تومان'],
    ['en-US', '12.5', '45,000 تومان'],
  ])('uses the %s locale without changing currency units', (locale, percent, currency) => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
    const pipe = TestBed.runInInjectionContext(() => new DiscountNumberPipe());
    expect(pipe.transform(12.5)).toBe(percent);
    expect(pipe.transform('45,000 تومان')).toBe(currency);
    expect(pipe.transform(null)).toBe('');
  });
});
