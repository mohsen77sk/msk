import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { MskSnackbarService } from '@msk/shared/services/snack-bar';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { of } from 'rxjs';
import { QuickNotesService } from '../../quick-notes.service';
import { QuickNote } from '../../quick-notes.types';
import { QuickNotesCardDetailsComponent } from './details.component';

describe('Quick-note price form', () => {
  const service = {
    getAllCategories: jest.fn(() => of([])),
    createQuickNote: jest.fn((body) => of(new QuickNote(body))),
    updateQuickNote: jest.fn((body) => of(new QuickNote(body))),
  };
  const data = { action: signal('new'), item: signal<QuickNote | undefined>(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
    data.action.set('new');
    data.item.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        { provide: MskSnackbarService, useValue: {} },
        { provide: MskConfirmationService, useValue: {} },
        { provide: QuickNotesService, useValue: service },
      ],
    });
  });

  const component = () =>
    TestBed.runInInjectionContext(() => {
      const instance = new QuickNotesCardDetailsComponent();
      instance.ngOnInit();
      return instance;
    });

  it.each([20000, 0, null])('sends price %s, converting empty to zero', (price) => {
    const form = component();
    form.form.patchValue({ label: 'شیر اضافه', price });
    form.saveAndClose();
    expect(service.createQuickNote).toHaveBeenCalledWith(expect.objectContaining({ price: price ?? 0 }));
  });

  it('loads and updates an existing price', () => {
    data.action.set('edit');
    data.item.set(new QuickNote({ id: 9, label: 'شیر اضافه', price: 20000 }));
    const form = component();
    expect(form.form.controls.price.value).toBe(20000);
    form.form.controls.price.setValue(30000);
    form.saveAndClose();
    expect(service.updateQuickNote).toHaveBeenCalledWith(expect.objectContaining({ id: 9, price: 30000 }));
  });

  it('blocks negative prices', () => {
    const form = component();
    form.form.patchValue({ label: 'شیر اضافه', price: -1 });
    form.saveAndClose();
    expect(form.form.controls.price.hasError('min')).toBe(true);
    expect(service.createQuickNote).not.toHaveBeenCalled();
  });
});
