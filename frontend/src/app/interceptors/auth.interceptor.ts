import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.getToken();
  const request = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(request).pipe(
    catchError((error: { status?: number }) => {
      // Skip /api/auth/ so bad login credentials or expired /logout calls do not loop.
      if (error?.status === 401 && !req.url.includes('/api/auth/')) {
        auth.clearSession();
        router.navigateByUrl('/perfil');
      }
      return throwError(() => error);
    }),
  );
};
