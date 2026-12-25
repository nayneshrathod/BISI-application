import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthStore } from '../auth/auth.store';
import { NotificationService } from '../services/notification.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthStore);
  const notify = inject(NotificationService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !req.url.includes('/auth/login')) {
        auth.logout();
        if (!router.url.includes('/auth/login')) {
          void router.navigate(['/auth/login']);
        }
        notify.error('Session expired', 'Please sign in again.');
      } else if (error.status === 403) {
        notify.error('Access denied', 'You do not have permission for this action.');
      } else if (error.status >= 500) {
        notify.error('Server error', 'Something went wrong. Please try again later.');
      }
      return throwError(() => error);
    })
  );
};
