import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { UserService } from '@msk/mirza/shell/core/user';
import { firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { superAdminGuard } from './super-admin.guard';
import { billingRoutes, messagesRoutes } from './settings.routes';

describe('admin messages guard', () => {
  const get = jest.fn();
  const redirect = { redirected: true };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { get } },
        { provide: Router, useValue: { createUrlTree: () => redirect } },
      ],
    });
  });
  const run = async () => {
    const value = TestBed.runInInjectionContext(() =>
      superAdminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    return isObservable(value) ? firstValueFrom(value) : value;
  };
  it('uses exactly the subscription admin guard', () => {
    expect(messagesRoutes[0].canActivate).toEqual(billingRoutes[0].canActivate);
    expect(messagesRoutes[0].canActivate).toContain(superAdminGuard);
    expect(messagesRoutes[1].canActivate).toBeUndefined();
  });
  it('allows super admins', async () => {
    get.mockReturnValue(of({ isSuperAdmin: true }));
    expect(await run()).toBe(true);
  });
  it('redirects normal members', async () => {
    get.mockReturnValue(of({ isSuperAdmin: false }));
    expect(await run()).toEqual(redirect);
  });
  it('denies access if loading the user fails', async () => {
    get.mockReturnValue(throwError(() => new Error('offline')));
    expect(await run()).toEqual(redirect);
  });
});
