import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card-surface p-4 sm:p-5 flex flex-col gap-2 h-full">
      <div class="flex items-start justify-between gap-2">
        <span class="text-xs sm:text-sm font-medium text-[var(--text-muted)]">{{ label() }}</span>
        @if (icon()) {
          <span
            class="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-base shrink-0"
            aria-hidden="true"
          >
            {{ icon() }}
          </span>
        }
      </div>
      <div class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
        {{ value() }}
      </div>
      @if (subtitle()) {
        <div class="text-xs font-medium flex items-center gap-1.5" [class]="toneClass()">
          <span>{{ subtitle() }}</span>
        </div>
      }
    </div>
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly subtitle = input<string>('');
  readonly icon = input<string>('');
  readonly tone = input<'default' | 'success' | 'warning' | 'danger' | 'info'>('default');

  toneClass(): string {
    switch (this.tone()) {
      case 'success':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'warning':
        return 'text-amber-600 dark:text-amber-400';
      case 'danger':
        return 'text-rose-600 dark:text-rose-400';
      case 'info':
        return 'text-blue-600 dark:text-blue-400';
      default:
        return 'text-[var(--text-muted)]';
    }
  }
}
