import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center text-center py-12 px-4 gap-3">
      <div
        class="w-14 h-14 rounded-2xl bg-[var(--bg-muted)] flex items-center justify-center text-2xl"
        aria-hidden="true"
      >
        {{ icon() }}
      </div>
      <h3 class="text-base font-semibold text-[var(--text-primary)]">{{ title() }}</h3>
      @if (description()) {
        <p class="text-sm text-[var(--text-muted)] max-w-sm">{{ description() }}</p>
      }
      @if (actionLabel()) {
        <button type="button" class="btn-primary mt-2" (click)="action.emit()">
          {{ actionLabel() }}
        </button>
      }
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input<string>('📭');
  readonly title = input<string>('Nothing here yet');
  readonly description = input<string>('');
  readonly actionLabel = input<string>('');
  readonly action = output<void>();
}
