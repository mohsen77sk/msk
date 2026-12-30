import { TestBed } from '@angular/core/testing';
import { HttpRequest, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { StoreService } from '@msk/mirza/shell/core/store';
import { MSK_APP_CONFIG } from '@msk/shared/utils/app-config';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('captured message store context', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: AuthService, useValue: { accessToken: '', needsRefresh: () => false } },
        { provide: StoreService, useValue: { currentStore: { id: 2 } } },
        { provide: MSK_APP_CONFIG, useValue: { apiEndpoint: 'http://api.test' } },
      ],
    }),
  );
  it('preserves a request scoped before the user switched stores', () => {
    const next = jest.fn(() => of(new HttpResponse()));
    TestBed.runInInjectionContext(() =>
      authInterceptor(
        new HttpRequest('GET', 'http://api.test/owner-messages', { headers: undefined }).clone({
          setHeaders: { 'store-id': '1' },
        }),
        next,
      ),
    ).subscribe();
    expect(next.mock.calls[0][0].headers.get('Store-Id')).toBe('1');
  });
  it('still adds the selected store for ordinary requests', () => {
    const next = jest.fn(() => of(new HttpResponse()));
    TestBed.runInInjectionContext(() =>
      authInterceptor(new HttpRequest('GET', 'http://api.test/product'), next),
    ).subscribe();
    expect(next.mock.calls[0][0].headers.get('Store-Id')).toBe('2');
  });
});
