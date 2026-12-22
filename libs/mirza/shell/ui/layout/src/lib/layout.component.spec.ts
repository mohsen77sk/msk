import { signal } from '@angular/core';
import { of } from 'rxjs';
import { BillingService, StoreService } from '@msk/mirza/shell/core/store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MSK_LAYOUT_CONFIG } from '@msk/shared/services/config';
import { LayoutComponent } from './layout.component';

describe('LayoutComponent', () => {
  let component: LayoutComponent;
  let fixture: ComponentFixture<LayoutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [
        provideRouter([]),
        { provide: MSK_LAYOUT_CONFIG, useValue: {} },
        { provide: BillingService, useValue: { status: signal(null), load: jest.fn() } },
        { provide: StoreService, useValue: { currentStore$: of(null) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
