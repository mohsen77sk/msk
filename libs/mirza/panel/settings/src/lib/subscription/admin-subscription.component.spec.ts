import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminSubscription, BillingService } from '@msk/mirza/shell/core/store';
import { of, throwError } from 'rxjs';
import { AdminSubscriptionComponent } from './admin-subscription.component';

const store: AdminSubscription = {
  id: 7,
  name: 'کافه آزمایش',
  plan: 'complimentary',
  endsAt: null,
  daysLeft: null,
  state: 'complimentary',
};
describe('super-admin subscription editor', () => {
  const billing = { adminStores: jest.fn(), updateSubscription: jest.fn(), load: jest.fn(() => of({})) };
  beforeEach(() => {
    jest.clearAllMocks();
    billing.adminStores.mockReturnValue(of([store]));
    billing.updateSubscription.mockReturnValue(of(store));
    TestBed.configureTestingModule({
      imports: [AdminSubscriptionComponent],
      providers: [provideRouter([]), { provide: BillingService, useValue: billing }],
    });
  });
  function setup() {
    const fixture = TestBed.createComponent(AdminSubscriptionComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('lists stores and submits the selected store with Persian date/days converted', () => {
    const fixture = setup();
    expect(fixture.nativeElement.textContent).toContain(store.name);
    const component = fixture.componentInstance;
    component.select(store);
    component.changePlan('monthly');
    component.endsAt = '۱۴۰۵/۱۰/۰۸';
    component.addDays = '۳۰';
    component.save();
    const [id, update] = billing.updateSubscription.mock.calls[0];
    expect(id).toBe(7);
    expect(update).toMatchObject({ plan: 'monthly', addDays: 30 });
    expect(new Date(update.endsAt).getFullYear()).toBe(2026);
    expect(component.message()).toContain('به‌روز شد');
  });
  it('clears the end when switching to complimentary', () => {
    const component = setup().componentInstance;
    component.select({ ...store, plan: 'monthly', endsAt: '2030-01-01T00:00:00Z' });
    component.changePlan('complimentary');
    component.save();
    expect(billing.updateSubscription).toHaveBeenCalledWith(7, { plan: 'complimentary', endsAt: null });
  });
  it('validates dates and positive integer days before writing', () => {
    const component = setup().componentInstance;
    component.select(store);
    component.endsAt = 'invalid';
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    component.endsAt = '';
    component.addDays = '-۱';
    component.save();
    expect(billing.updateSubscription).not.toHaveBeenCalled();
    expect(component.error()).toContain('عدد صحیح');
  });
  it('keeps the form available after failed saves', () => {
    billing.updateSubscription.mockReturnValue(throwError(() => new Error('network')));
    const component = setup().componentInstance;
    component.select(store);
    component.addDays = '۳';
    component.save();
    expect(component.error()).toContain('ذخیره اشتراک ناموفق');
    expect(component.selected()?.id).toBe(7);
    expect(component.saving()).toBe(false);
  });
  it('shows access/load failure without a store list', () => {
    billing.adminStores.mockReturnValue(throwError(() => new Error('forbidden')));
    const component = setup().componentInstance;
    expect(component.stores()).toEqual([]);
    expect(component.error()).toContain('مدیر کل');
  });
});
