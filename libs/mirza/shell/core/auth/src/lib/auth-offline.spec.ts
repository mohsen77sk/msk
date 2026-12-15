import { TestBed } from '@angular/core/testing';
import { provideHttpClient, HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { firstValueFrom, throwError } from 'rxjs';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { StoreService } from '@msk/mirza/shell/core/store';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

const token = (typ: string, seconds: number) =>
  `e30.${btoa(JSON.stringify({ id: 17, typ, exp: Math.floor(Date.now() / 1000) + seconds }))}.signature`;

describe('Offline session', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'https://api.test' } },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    auth.accessToken = token('access', -60);
    auth.refreshToken = token('refresh', 86400);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('opens an existing session offline even when the access token expired', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    expect(await firstValueFrom(auth.check())).toBe(true);
    http.expectNone('https://api.test/auth/refresh');
  });

  it('keeps tokens and admits startup when refresh fails with a network error', async () => {
    const previous = auth.refreshToken;
    const check = firstValueFrom(auth.check());
    http.expectOne('https://api.test/auth/refresh').error(new ProgressEvent('error'), { status: 0 });
    expect(await check).toBe(true);
    expect(auth.refreshToken).toBe(previous);
    expect(auth.accessToken).not.toBe('');
  });

  it('propagates transport failure to checkout so it can queue instead of sending unauthenticated', async () => {
    const result = firstValueFrom(auth.refreshTokens());
    http.expectOne('https://api.test/auth/refresh').error(new ProgressEvent('error'), { status: 0 });
    await expect(result).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.refreshToken).not.toBe('');
  });

  it('does not treat server rejection as an offline session', async () => {
    const check = firstValueFrom(auth.check());
    http.expectOne('https://api.test/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await check).toBe(false);
  });

  it('does not log out after a 401 when its refresh attempt fails due to network', async () => {
    TestBed.resetTestingModule();
    const network = new HttpErrorResponse({ status: 0 });
    const service = {
      accessToken: token('access', 3600),
      needsRefresh: () => false,
      refreshTokens: () => throwError(() => network),
      signOut: jest.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: service },
        { provide: StoreService, useValue: { currentStore: { id: 1 } } },
        { provide: Router, useValue: { navigate: jest.fn() } },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'https://api.test' } },
      ],
    });
    const response = TestBed.runInInjectionContext(() =>
      authInterceptor(new HttpRequest('POST', 'https://api.test/sale', {}), () =>
        throwError(() => new HttpErrorResponse({ status: 401 })),
      ),
    );
    await expect(firstValueFrom(response)).rejects.toBe(network);
    expect(service.signOut).not.toHaveBeenCalled();
  });
});
