import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { NotificationService } from '../services/notification.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const notify = inject(NotificationService);

  if (auth.isAdmin()) {
    return true;
  }

  notify.warning('Admin access required', 'You do not have permission to view that section.');
  return router.createUrlTree(['/dashboard']);
};
