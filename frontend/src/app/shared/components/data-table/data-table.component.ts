import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { SkeletonComponent } from '../skeleton/skeleton.component';

export interface TableColumn<T = Record<string, unknown>> {
  key: keyof T | string;
  label: string;
  align?: 'left' | 'right' | 'center';
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card-surface overflow-hidden">
      @if (loading()) {
        <div class="p-4 flex flex-col gap-3">
          @for (row of [1, 2, 3, 4]; track row) {
            <app-skeleton height="2.25rem" />
          }
        </div>
      } @else if (!rows().length) {
        <app-empty-state [title]="emptyTitle()" [description]="emptyDescription()" />
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left border-collapse">
            <thead>
              <tr class="bg-[var(--bg-muted)] border-b border-[var(--border-color)]">
                @for (col of columns(); track col.key) {
                  <th
                    class="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap"
                    [class.text-right]="col.align === 'right'"
                    [class.text-center]="col.align === 'center'"
                  >
                    {{ col.label }}
                  </th>
                }
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-color)]">
              @for (row of rows(); track $index) {
                <tr class="hover:bg-[var(--bg-muted)]/50 transition-colors">
                  @for (col of columns(); track col.key) {
                    <td
                      class="px-4 py-3 text-[var(--text-primary)] whitespace-nowrap"
                      [class.text-right]="col.align === 'right'"
                      [class.text-center]="col.align === 'center'"
                    >
                      {{ cellValue(row, col.key) }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class DataTableComponent {
  readonly columns = input.required<TableColumn[]>();
  readonly rows = input.required<Record<string, unknown>[]>();
  readonly loading = input<boolean>(false);
  readonly emptyTitle = input<string>('No records found');
  readonly emptyDescription = input<string>('Try adjusting your filters or adding a new entry.');

  cellValue(row: Record<string, unknown>, key: string | number | symbol): string {
    const val = row[String(key)];
    return val === null || val === undefined || val === '' ? '—' : String(val);
  }
}
