import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MskMediaWatcherService } from '@msk/shared/services/media-watcher';
import { of } from 'rxjs';
import { MskTranslocoTestingModule } from '@msk/shared/utils/transloco';
import { MskDialogComponent } from './dialog.component';

describe('MskDialogComponent', () => {
  let component: MskDialogComponent;
  let fixture: ComponentFixture<MskDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        MskTranslocoTestingModule({ langs: { fa: { close: 'بستن' }, en: { close: 'Close' } } }),
        MatDialogModule,
        MskDialogComponent,
      ],
      providers: [
        { provide: MatDialogRef, useValue: { addPanelClass: jest.fn(), removePanelClass: jest.fn() } },
        { provide: MskMediaWatcherService, useValue: { onMediaChange$: of({ matchingAliases: ['md'] }) } },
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

  it.each([false, true])(
    'names the close control and disables dismissal while pending (fullscreen=%s)',
    async (fullscreen) => {
      fixture.componentRef.setInput('hasAction', true);
      fixture.detectChanges();
      component.isFullScreen.set(fullscreen);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const close: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-label]');
      expect(['Close', 'بستن']).toContain(close.getAttribute('aria-label'));
      expect(close.disabled).toBe(false);
      close.focus();
      expect(document.activeElement).toBe(close);
      fixture.componentRef.setInput('closeDisabled', true);
      fixture.detectChanges();
      const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
      expect(buttons.every((button) => button.disabled)).toBe(true);
    },
  );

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
