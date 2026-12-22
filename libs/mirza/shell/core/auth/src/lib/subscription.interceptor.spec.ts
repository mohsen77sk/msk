import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { firstValueFrom, throwError } from 'rxjs';
import { subscriptionInterceptor } from './subscription.interceptor';

describe('subscription HTTP errors', () => {
  const dialog = { getDialogById: jest.fn(), open: jest.fn() };
  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'https://api.test' } },
      ],
    });
  });
  it.each([
    [402, 'SUBSCRIPTION_EXPIRED', true],
    [402, 'OTHER_ERROR', false],
    [403, 'SUBSCRIPTION_EXPIRED', false],
  ])('handles status %s code %s without swallowing the write error', async (status, code, opens) => {
    const error = new HttpErrorResponse({ status, error: { code } });
    const result = TestBed.runInInjectionContext(() =>
      subscriptionInterceptor(new HttpRequest('POST', 'https://api.test/sale', {}), () => throwError(() => error)),
    );
    await expect(firstValueFrom(result)).rejects.toBe(error);
    expect(dialog.open).toHaveBeenCalledTimes(opens ? 1 : 0);
  });
  it('deduplicates simultaneous expiry dialogs', async () => {
    dialog.getDialogById.mockReturnValue({});
    const error = new HttpErrorResponse({ status: 402, error: { code: 'SUBSCRIPTION_EXPIRED' } });
    const result = TestBed.runInInjectionContext(() =>
      subscriptionInterceptor(new HttpRequest('POST', 'https://api.test/sale', {}), () => throwError(() => error)),
    );
    await expect(firstValueFrom(result)).rejects.toBe(error);
    expect(dialog.open).not.toHaveBeenCalled();
    dialog.getDialogById.mockReset();
  });
});
