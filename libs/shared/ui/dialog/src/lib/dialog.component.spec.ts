import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MSK_LAYOUT_CONFIG } from '@msk/shared/services/config';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { MskDialogComponent } from './dialog.component';

describe('MskDialogComponent', () => {
  let component: MskDialogComponent;
  let fixture: ComponentFixture<MskDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MskTranslocoTestingModule(), MatDialogModule, MskDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: { addPanelClass: jest.fn(), removePanelClass: jest.fn() } },
        { provide: MSK_LAYOUT_CONFIG, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MskDialogComponent);
    fixture.componentRef.setInput('title', 'Test Title');
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('waits for loading content and follows scrolling after content is recreated', () => {
    fixture.componentRef.setInput('isLoading', true);
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.dialogContent()).toBeUndefined();
    expect(component.isScrolled()).toBe(false);

    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();
    const original = component.dialogContent()!.getElementRef().nativeElement;
    original.scrollTop = 11;
    original.dispatchEvent(new Event('scroll'));
    expect(component.isScrolled()).toBe(true);
    original.scrollTop = 10;
    original.dispatchEvent(new Event('scroll'));
    expect(component.isScrolled()).toBe(false);
    original.scrollTop = 200;
    original.dispatchEvent(new Event('scroll'));

    fixture.componentRef.setInput('isLoading', true);
    fixture.detectChanges();
    expect(component.dialogContent()).toBeUndefined();
    expect(component.isScrolled()).toBe(false);

    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();
    const replacement = component.dialogContent()!.getElementRef().nativeElement;
    expect(replacement).not.toBe(original);
    original.dispatchEvent(new Event('scroll'));
    expect(component.isScrolled()).toBe(false);
    replacement.scrollTop = 20;
    replacement.dispatchEvent(new Event('scroll'));
    expect(component.isScrolled()).toBe(true);

    fixture.destroy();
    replacement.scrollTop = 0;
    replacement.dispatchEvent(new Event('scroll'));
    expect(component.isScrolled()).toBe(true);
  });
});
