import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { SnappfoodLookupComponent } from './snappfood-lookup.component';
import { SnappfoodService } from './snappfood.service';

describe('Snappfood searchable picker', () => {
  const lookup = jest.fn();
  beforeEach(() => {
    lookup.mockReset().mockReturnValue(of({ items: [{ id: 1, name: 'قهوه' }], total: 31 }));
    TestBed.configureTestingModule({
      imports: [SnappfoodLookupComponent],
      providers: [{ provide: SnappfoodService, useValue: { lookup } }],
    });
  });
  it('debounces search, cancels stale results and supports paging', fakeAsync(() => {
    const pending = new Subject<unknown>();
    lookup.mockReturnValueOnce(pending);
    const fixture = TestBed.createComponent(SnappfoodLookupComponent);
    fixture.detectChanges();
    tick(250);
    const picker = fixture.componentInstance;
    picker.query('ق');
    tick(100);
    picker.query('قهوه');
    tick(250);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(lookup).toHaveBeenLastCalledWith('product', 'قهوه', 1);
    pending.next({ items: [{ id: 99, name: 'قدیمی' }], total: 1 });
    expect(picker.items()[0].id).toBe(1);
    picker.move(1);
    tick(250);
    expect(lookup).toHaveBeenLastCalledWith('product', 'قهوه', 2);
    fixture.destroy();
  }));
  it('offers retry after lookup failure and emits the selected product', fakeAsync(() => {
    lookup.mockReturnValueOnce(throwError(() => ({ code: 'UNKNOWN' })));
    const fixture = TestBed.createComponent(SnappfoodLookupComponent);
    fixture.detectChanges();
    tick(250);
    const picker = fixture.componentInstance;
    expect(picker.failed()).toBe(true);
    picker.query('');
    tick(250);
    fixture.detectChanges();
    const selected = jest.spyOn(picker.selected, 'emit');
    fixture.nativeElement.querySelector('.sf-choice').click();
    expect(selected).toHaveBeenCalledWith({ id: 1, name: 'قهوه' });
    expect(fixture.nativeElement.querySelector('.sf-choice').type).toBe('button');
    fixture.destroy();
  }));
});
