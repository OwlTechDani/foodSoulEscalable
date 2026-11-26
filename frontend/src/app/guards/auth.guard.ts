import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.getToken() ? true : router.createUrlTree(['/perfil']);
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.getToken()) return router.createUrlTree(['/perfil']);
  if (auth.user) return auth.user.role === 'admin' ? true : router.createUrlTree(['/perfil']);
  return auth.waitForSession().pipe(
    map(user => (user?.role === 'admin' ? true : router.createUrlTree(['/perfil']))),
  );
};
