import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed bottom-20 md:bottom-5 right-4 left-4 md:left-auto z-[100] flex flex-col gap-2 max-w-sm md:w-96 pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      @for (toast of notify.toasts(); track toast.id) {
        <div
          class="pointer-events-auto card-surface p-3.5 shadow-lg border-l-4 flex items-start gap-3 animate-fade-in"
          [class]="borderClass(toast.type)"
          role="status"
        >
          <span class="text-lg leading-none mt-0.5">{{ iconFor(toast.type) }}</span>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-semibold text-[var(--text-primary)]">{{ toast.title }}</p>
            @if (toast.message) {
              <p class="text-xs text-[var(--text-secondary)] mt-0.5">{{ toast.message }}</p>
            }
          </div>
          <button
            type="button"
            class="min-h-[32px] min-w-[32px] -mr-1 -mt-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
            (click)="notify.dismiss(toast.id)"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly notify = inject(NotificationService);

  borderClass(type: string): string {
    switch (type) {
      case 'success':
        return 'border-l-emerald-500';
      case 'error':
        return 'border-l-rose-500';
      case 'warning':
        return 'border-l-amber-500';
      default:
        return 'border-l-blue-500';
    }
  }

  iconFor(type: string): string {
    switch (type) {
      case 'success':
        return '✅';
      case 'error':
        return '❌';
      case 'warning':
        return '⚠️';
      default:
        return 'ℹ️';
    }
  }
}
