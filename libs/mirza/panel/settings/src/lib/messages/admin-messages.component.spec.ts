import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { OwnerMessagesService } from '@msk/mirza/shell/core/notifications';
import { MskConfirmationService } from '@msk/shared/services/confirmation';
import { of, Subject, throwError } from 'rxjs';
import { AdminMessagesComponent } from './admin-messages.component';

describe('admin message confirmation', () => {
  const preview = jest.fn();
  const send = jest.fn();
  const open = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: OwnerMessagesService,
          useValue: {
            preview,
            send,
            adminStores: () => of([]),
            rules: () => of([]),
            history: () => of({ items: [], total: 0 }),
          },
        },
        {
          provide: TranslocoService,
          useValue: {
            translate: (key: string, params?: { count: number }) => (params ? `${key}: ${params.count}` : key),
          },
        },
        { provide: MskConfirmationService, useValue: { open } },
      ],
    });
    preview.mockReturnValue(of({ count: 2 }));
    send.mockReturnValue(of({ id: 1 }));
  });
  const make = () => TestBed.runInInjectionContext(() => new AdminMessagesComponent());
  it('requires preview then confirmation with the count before sending', () => {
    const component = make();
    component.selected = [1, 2];
    component.title = 'سلام';
    component.body = 'پیام';
    component.send();
    expect(send).not.toHaveBeenCalled();
    component.preview();
    open.mockReturnValue({ afterClosed: () => of('confirmed') });
    component.send();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ message: 'messages.confirmCount: 2' }));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ expectedCount: 2, storeIds: [1, 2], title: 'سلام' }));
  });
  it('never sends when confirmation is cancelled', () => {
    const component = make();
    component.preview();
    open.mockReturnValue({ afterClosed: () => of('cancelled') });
    component.send();
    expect(send).not.toHaveBeenCalled();
    expect(component.busy()).toBe(false);
  });
  it('discards a preview response if its audience changed while loading', () => {
    const pending = new Subject<{ count: number }>();
    preview.mockReturnValue(pending);
    const component = make();
    component.preview();
    component.selected = [3];
    component.invalidate();
    pending.next({ count: 2 });
    pending.complete();
    expect(component.previewCount()).toBeNull();
  });
  it('requires a fresh preview after a send failure', () => {
    const component = make();
    component.preview();
    open.mockReturnValue({ afterClosed: () => of('confirmed') });
    send.mockReturnValue(throwError(() => new Error('409')));
    component.send();
    expect(component.previewCount()).toBeNull();
    expect(component.error()).toBe('sendFailed');
  });
});
