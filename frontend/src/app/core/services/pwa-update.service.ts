import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { NotificationService } from './notification.service';

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly notify = inject(NotificationService);

  readonly updateAvailable = signal(false);
  readonly isOffline = signal(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  init(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOffline.set(false);
        this.notify.success('Back online', 'Connection restored.');
      });
      window.addEventListener('offline', () => {
        this.isOffline.set(true);
        this.notify.warning('Offline mode', 'Showing cached data until reconnected.');
      });
    }

    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates
      .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
      .subscribe(() => {
        this.updateAvailable.set(true);
        this.notify.info('Update available', 'A new version of BISI Manager is ready.');
      });
  }

  applyUpdate(): void {
    if (this.swUpdate.isEnabled) {
      this.swUpdate.activateUpdate().then(() => document.location.reload());
    }
  }
}
