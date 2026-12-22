import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AdminSubscription, BillingService } from '@msk/mirza/shell/core/store';
import { of, Subject, throwError } from 'rxjs';
import { AdminSubscriptionDialogComponent } from './admin-subscription-dialog.component';

const store: AdminSubscription = {
  id: 7,
  name: 'کافه آزمایش',
  plan: 'complimentary',
  endsAt: null,
  daysLeft: null,
  state: 'complimentary',
};
describe('subscription edit dialog', () => {
  const dialogRef = { close: jest.fn(), updateSize: jest.fn(), disableClose: false };
  const billing = { adminStores: jest.fn(), updateSubscription: jest.fn(), load: jest.fn(() => of({})) };
  beforeEach(() => {
    jest.clearAllMocks();
    dialogRef.disableClose = false;
    billing.adminStores.mockReturnValue(of([store]));
    billing.updateSubscription.mockReturnValue(of(store));
    TestBed.configureTestingModule({
      imports: [AdminSubscriptionDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: store },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: BillingService, useValue: billing },
      ],
    });
  });
  function setup() {
    const fixture = TestBed.createComponent(AdminSubscriptionDialogComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('submits Persian dates/days and closes with the saved store', () => {
    const fixture = setup();
    expect(fixture.nativeElement.textContent).toContain(store.name);
    const component = fixture.componentInstance;
    component.changePlan('monthly');
    component.endsAt = '۱۴۰۵/۱۰/۰۸';
    component.addDays = '۳۰';
    component.save();
    const [id, update] = billing.updateSubscription.mock.calls[0];
    expect(id).toBe(7);
    expect(update).toMatchObject({ plan: 'monthly', addDays: 30 });
    expect(new Date(update.endsAt).getFullYear()).toBe(2026);
    expect(dialogRef.close).toHaveBeenCalledWith(store);
  });
  it('clears the end when switching to complimentary', () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {
      useValue: { ...store, plan: 'monthly', endsAt: '2030-01-01T00:00:00Z' },
    });
    const component = setup().componentInstance;
    component.changePlan('complimentary');
    component.save();
    expect(billing.updateSubscription).toHaveBeenCalledWith(7, { plan: 'complimentary', endsAt: null });
  });
  it('validates dates and positive integer days before writing', () => {
    const component = setup().componentInstance;
    component.endsAt = 'invalid';
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    component.endsAt = '';
    component.addDays = '-۱';
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    expect(component.error()).toContain('عدد صحیح');
  });
  it.each(['۰', '۱٫۵', '1.5', '۳۶۵۰۱', 'abc'])('rejects invalid extension %s', (days) => {
    const component = setup().componentInstance;
    component.addDays = days;
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    expect(component.error()).toContain('عدد صحیح');
  });
  it('rejects an impossible Jalali date', () => {
    const component = setup().componentInstance;
    component.endsAt = '۱۴۰۵/۱۳/۳۲';
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    expect(component.error()).toContain('تاریخ شمسی معتبر');
  });
  it('keeps the form available after failed saves', () => {
    billing.updateSubscription.mockReturnValue(throwError(() => new Error('network')));
    const component = setup().componentInstance;
    component.addDays = '۳';
    component.save();
    expect(component.error()).toContain('ذخیره اشتراک ناموفق');
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(dialogRef.disableClose).toBe(false);
    expect(component.saving()).toBe(false);
  });
  it('prevents duplicate saves and dismissal while the request is pending', () => {
    const request = new Subject<AdminSubscription>();
    billing.updateSubscription.mockReturnValue(request);
    const component = setup().componentInstance;
    component.addDays = '۳۰';
    component.save();
    component.save();
    expect(billing.updateSubscription).toHaveBeenCalledTimes(1);
    expect(dialogRef.disableClose).toBe(true);
    request.next(store);
    request.complete();
    expect(component.saving()).toBe(false);
    expect(dialogRef.disableClose).toBe(false);
  });
  it('does not PATCH an unchanged form and cancels without saving', () => {
    const fixture = setup();
    fixture.componentInstance.save();
    expect(fixture.componentInstance.message()).toContain('تغییری');
    const cancel = fixture.nativeElement.querySelector('[matDialogClose]') as HTMLButtonElement;
    cancel.click();
    expect(dialogRef.close).toHaveBeenCalled();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
  });
});
