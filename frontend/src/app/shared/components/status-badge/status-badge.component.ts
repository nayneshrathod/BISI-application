import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap"
      [class]="badgeClasses()"
    >
      <span class="w-1.5 h-1.5 rounded-full bg-current opacity-80"></span>
      {{ label() || status() }}
    </span>
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();
  readonly label = input<string>('');

  readonly badgeClasses = computed(() => {
    const s = this.status().toUpperCase();
    if (['PAID', 'SETTLED', 'ACTIVE', 'COMPLETED', 'SENT', 'WON'].includes(s)) {
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300';
    }
    if (['PARTIAL', 'OPEN', 'PENDING', 'UPCOMING'].includes(s)) {
      return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
    }
    if (['LATE', 'OVERDUE', 'CANCELLED', 'FAILED', 'INACTIVE'].includes(s)) {
      return 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300';
    }
    if (['ADMIN', 'IN_APP_RANDOM', 'UPI', 'TRANSFERRED'].includes(s)) {
      return 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300';
    }
    return 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200';
  });
}
