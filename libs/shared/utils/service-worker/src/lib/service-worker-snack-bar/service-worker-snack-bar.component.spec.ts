import { ComponentFixture, fakeAsync, flush, TestBed } from '@angular/core/testing';
import { MAT_SNACK_BAR_DATA } from '@angular/material/snack-bar';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { MskServiceWorkerSnackBarComponent } from './service-worker-snack-bar.component';

describe('MskServiceWorkerSnackBarComponent', () => {
  let fixture: ComponentFixture<MskServiceWorkerSnackBarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [{ provide: MAT_SNACK_BAR_DATA, useValue: { applyUpdate: jest.fn() } }],
      imports: [
        MskTranslocoTestingModule({
          langs: { en: {}, fa: {} },
          translocoConfig: { defaultLang: 'fa', availableLangs: ['en', 'fa'] },
        }),
        MskServiceWorkerSnackBarComponent,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MskServiceWorkerSnackBarComponent);
  });

  it('renders the translated update prompt and calls the supplied action', fakeAsync(() => {
    fixture.detectChanges();
    flush();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('نسخه جدید آماده است');
    expect(fixture.nativeElement.textContent).toContain('بروزرسانی');
    fixture.nativeElement.querySelector('button').click();
    expect(TestBed.inject(MAT_SNACK_BAR_DATA).applyUpdate).toHaveBeenCalledTimes(1);
  }));
});
