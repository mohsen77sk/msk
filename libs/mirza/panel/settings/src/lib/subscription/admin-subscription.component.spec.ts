import { TranslocoTestingModule } from '@jsverse/transloco';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { AdminSubscription, BillingService } from '@msk/mirza/shell/core/store';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { of, throwError } from 'rxjs';
import { AdminSubscriptionComponent } from './admin-subscription.component';
import { AdminSubscriptionDialogComponent } from './admin-subscription-dialog.component';

const store: AdminSubscription = {
  id: 7,
  name: 'کافه آزمایش',
  plan: 'monthly',
  endsAt: '2026-12-29T10:00:00Z',
  daysLeft: 7,
  state: 'active',
};
describe('admin subscription store list', () => {
  const billing = { adminStores: jest.fn(), load: jest.fn(() => of({})) };
  const dialog = { open: jest.fn() };
  const snack = { success: jest.fn() };
  beforeEach(() => {
    jest.clearAllMocks();
    billing.adminStores.mockReturnValue(of([store]));
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
    TestBed.configureTestingModule({
      imports: [
        AdminSubscriptionComponent,
        TranslocoTestingModule.forRoot({
          langs: { fa: { messages: { adminTitle: 'پیام به مشتری‌ها' } } },
          translocoConfig: { availableLangs: ['fa'], defaultLang: 'fa' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: BillingService, useValue: billing },
        { provide: MskSnackbarService, useValue: snack },
      ],
    }).overrideProvider(MatDialog, { useValue: dialog });
  });
  function setup() {
    const fixture = TestBed.createComponent(AdminSubscriptionComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('renders plan, status and Persian Jalali date, with no inline form', () => {
    const fixture = setup();
    const row = fixture.nativeElement.querySelector('.msk-list-item') as HTMLButtonElement;
    expect(row.textContent).toContain(store.name);
    expect(row.textContent).toContain('ماهانه');
    expect(row.textContent).toContain('۱۴۰۵');
    expect(row.textContent).not.toMatch(/[0-9]/);
    expect(row.querySelector('[data-state="active"]')?.textContent).toContain('فعال');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    row.click();
    expect(dialog.open).toHaveBeenCalledWith(AdminSubscriptionDialogComponent, { data: store, direction: 'rtl' });
    expect(billing.adminStores).toHaveBeenCalledTimes(1);
    expect(snack.success).not.toHaveBeenCalled();
  });
  it('filters store names and shows an empty search result', () => {
    const fixture = setup();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'كافه';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.msk-list-item')).toHaveLength(1);
    input.value = 'نام دیگر';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.msk-list-item')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('فروشگاهی با این نام پیدا نشد');
  });
  it('refreshes the list and billing and shows a success snack after saving', () => {
    const fixture = setup();
    const saved = { ...store, plan: 'complimentary', state: 'complimentary', endsAt: null };
    dialog.open.mockReturnValue({ afterClosed: () => of(saved) });
    billing.adminStores.mockReturnValue(of([saved]));
    fixture.componentInstance.edit(store);
    fixture.detectChanges();
    expect(snack.success).toHaveBeenCalledWith('اشتراک فروشگاه به‌روز شد.');
    expect(billing.adminStores).toHaveBeenCalledTimes(2);
    expect(billing.load).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('هدیه');
    expect(fixture.nativeElement.textContent).toContain('بدون تاریخ پایان');
  });
  it('allows retry after load failure', () => {
    billing.adminStores.mockReturnValue(throwError(() => new Error('forbidden')));
    const fixture = setup();
    expect(fixture.componentInstance.error()).toContain('مدیر کل');
    billing.adminStores.mockReturnValue(of([store]));
    fixture.componentInstance.load();
    expect(fixture.componentInstance.error()).toBe('');
    expect(fixture.componentInstance.stores()).toEqual([store]);
  });
});
