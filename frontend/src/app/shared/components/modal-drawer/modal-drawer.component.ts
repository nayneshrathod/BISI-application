import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-modal-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end">
        <div
          class="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] transition-opacity"
          (click)="closed.emit()"
          aria-hidden="true"
        ></div>
        <div
          class="relative z-10 w-full max-h-[90vh] md:max-h-full md:h-full md:max-w-lg bg-[var(--bg-surface)] border-t md:border-t-0 md:border-l border-[var(--border-color)] rounded-t-2xl md:rounded-none shadow-2xl flex flex-col animate-fade-in"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
        >
          <div class="flex items-center justify-between px-5 py-4 border-b border-[var(--border-color)] shrink-0">
            <div>
              <h2 class="text-lg font-bold text-[var(--text-primary)]">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="text-xs text-[var(--text-muted)] mt-0.5">{{ subtitle() }}</p>
              }
            </div>
            <button
              type="button"
              class="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              (click)="closed.emit()"
              aria-label="Close panel"
            >
              ✕
            </button>
          </div>
          <div class="flex-1 overflow-y-auto px-5 py-4">
            <ng-content />
          </div>
          <div class="px-5 py-3 border-t border-[var(--border-color)] bg-[var(--bg-surface)] shrink-0 empty:hidden">
            <ng-content select="[drawer-footer]" />
          </div>
        </div>
      </div>
    }
  `,
})
export class ModalDrawerComponent {
  readonly open = input.required<boolean>();
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly closed = output<void>();
}
