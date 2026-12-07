import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const adminHttpInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/admin')) {
    return next(req);
  }

  const router = inject(Router);
  const cloned = req.clone({ setHeaders: { 'X-Requested-With': 'XMLHttpRequest' } });

  return next(cloned).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !req.url.endsWith('/api/admin/login') &&
        !req.url.endsWith('/api/admin/me')
      ) {
        router.navigateByUrl('/admin/prijava');
      }

      return throwError(() => error);
    }),
  );
};
