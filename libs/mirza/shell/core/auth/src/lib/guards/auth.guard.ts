import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../auth.service';

export const AuthGuard: CanActivateFn | CanActivateChildFn = (route, state) => {
  const router: Router = inject(Router);

  // Check the authentication status
  return inject(AuthService)
    .check()
    .pipe(
      switchMap((authenticated) => {
        // If the user is not authenticated...
        if (!authenticated) {
          // Redirect to the sign-in page with a redirectUrl param
          // Encode the whole URL so its own query params (e.g. ?status=ok&ref=…) stay inside redirectURL
          const queryParams = state.url === '/sign-out' ? {} : { redirectURL: state.url };
          const urlTree = router.createUrlTree(['/sign-in'], { queryParams });

          return of(urlTree);
        }

        // Allow the access
        return of(true);
      }),
    );
};
