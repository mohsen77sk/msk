import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserService } from '@msk/mirza/shell/core/user';
import { catchError, map, of, take } from 'rxjs';
export const superAdminGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(UserService)
    .get()
    .pipe(
      take(1),
      map((user) => user.isSuperAdmin === true || router.createUrlTree(['/panel/settings/subscription'])),
      catchError(() => of(router.createUrlTree(['/panel/settings/subscription']))),
    );
};
