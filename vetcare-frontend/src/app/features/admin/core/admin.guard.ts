import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AdminAuthService } from './admin-auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  return auth.checkSession().pipe(
    map(() => true),
    catchError(() => of(router.createUrlTree(['/admin/prijava']))),
  );
};

export const redirectIfAuthenticatedGuard: CanActivateFn = () => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  return auth.checkSession().pipe(
    map(() => router.createUrlTree(['/admin'])),
    catchError(() => of(true)),
  );
};
