import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DashboardComponent } from './dashboard.component';

@Component({
  selector:
    'mz-sales-revenue-summary, mz-orders-summary, mz-payment-summary, mz-top-products, mz-top-categories, mz-top-customers',
  template: '',
})
class DashboardCardStubComponent {}

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DashboardComponent] })
      .overrideComponent(DashboardComponent, { set: { imports: [DashboardCardStubComponent] } })
      .compileComponents();
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  });

  it('includes the six existing reports', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.msk-mat-card-outlined')).toHaveLength(6);
  });
});
