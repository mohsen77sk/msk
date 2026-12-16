import { DEFAULT_CURRENCY_CODE, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PosAddonToggleComponent } from './pos-addon-toggle.component';

describe('POS add-on toggle', () => {
  it('separates the price, exposes selection, and emits without changing cart state', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'fa-IR' },
        { provide: DEFAULT_CURRENCY_CODE, useValue: 'IRT' },
      ],
    });
    const fixture = TestBed.createComponent(PosAddonToggleComponent);
    fixture.componentRef.setInput('label', 'شیر اضافه');
    fixture.componentRef.setInput('price', 123);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.textContent).toContain('شیر اضافه');
    expect(button.querySelector('.border-s')?.textContent?.trim()).toBe('\u206612\u2069 تومان');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    const toggle = jest.fn();
    fixture.componentInstance.toggled.subscribe(toggle);
    button.click();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fixture.componentRef.setInput('selected', true);
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fixture.componentRef.setInput('price', 0);
    fixture.detectChanges();
    expect(button.querySelector('.border-s')).toBeNull();
  });
});
