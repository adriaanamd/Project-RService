import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/user.model';
import { AuthService } from '../services/auth.service';

export function roleGuard(allowedRoles: UserRole[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const user = auth.currentUser();
    if (!user) {
      return router.createUrlTree(['/signin']);
    }
    if (allowedRoles.includes(user.role)) {
      return true;
    }
    return router.createUrlTree([user.role === 'admin' ? '/admin' : '/app/map']);
  };
}
