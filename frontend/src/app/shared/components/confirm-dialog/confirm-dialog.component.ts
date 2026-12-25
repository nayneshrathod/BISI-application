import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px]" (click)="cancelled.emit()"></div>
        <div
          class="relative z-10 w-full max-w-md card-surface p-6 shadow-2xl animate-fade-in"
          role="alertdialog"
          aria-modal="true"
        >
          <h3 class="text-lg font-bold text-[var(--text-primary)]">{{ title() }}</h3>
          <p class="text-sm text-[var(--text-secondary)] mt-2">{{ message() }}</p>
          <div class="flex items-center justify-end gap-2 mt-6">
            <button type="button" class="btn-secondary" (click)="cancelled.emit()">
              {{ cancelLabel() }}
            </button>
            <button
              type="button"
              class="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white cursor-pointer transition-colors"
              [class]="danger() ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'"
              (click)="confirmed.emit()"
            >
              {{ confirmLabel() }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly open = input.required<boolean>();
  readonly title = input<string>('Confirm action');
  readonly message = input<string>('Are you sure you want to proceed?');
  readonly confirmLabel = input<string>('Confirm');
  readonly cancelLabel = input<string>('Cancel');
  readonly danger = input<boolean>(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
