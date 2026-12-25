import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  timestamp: string;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Reports &amp; Audit Log</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Transparent collection vs payout summary, immutable audit trail, and CSV export.
          </p>
        </div>
        <button
          type="button"
          (click)="exportCsv()"
          class="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
        >
          Export CSV
        </button>
      </div>

      <!-- Collection vs Payout Summary (Deferred heavy view) -->
      @defer (on idle) {
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <p class="text-xs font-medium uppercase text-slate-500">Total Collected</p>
            <p class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{{ totalCollected() | currency:'INR':'symbol':'1.0-0' }}</p>
            <div class="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-emerald-500 transition-all" [style.width.%]="collectionPercent()"></div>
            </div>
          </div>
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <p class="text-xs font-medium uppercase text-slate-500">Total Paid Out</p>
            <p class="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{{ totalPaidOut() | currency:'INR':'symbol':'1.0-0' }}</p>
            <div class="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-indigo-500 transition-all" [style.width.%]="payoutPercent()"></div>
            </div>
          </div>
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <p class="text-xs font-medium uppercase text-slate-500">Cash in Hand / Balance</p>
            <p class="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{{ (totalCollected() - totalPaidOut()) | currency:'INR':'symbol':'1.0-0' }}</p>
            <p class="text-xs text-slate-500 mt-2">Ready for upcoming draw payout</p>
          </div>
        </div>
      } @placeholder {
        <div class="h-28 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse"></div>
      }

      <!-- Transparent Audit Log Table -->
      <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div class="p-5 border-b border-slate-200 dark:border-slate-800">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Audit Trail</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th class="px-4 py-3">Actor</th>
                <th class="px-4 py-3">Action</th>
                <th class="px-4 py-3">Entity</th>
                <th class="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
              @for (entry of auditLogs(); track entry.id) {
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td class="px-4 py-3 font-medium text-slate-900 dark:text-white">{{ entry.actor }}</td>
                  <td class="px-4 py-3">
                    <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300">
                      {{ entry.action }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-slate-600 dark:text-slate-300">{{ entry.entity }}</td>
                  <td class="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{{ entry.timestamp }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly totalCollected = signal(0);
  protected readonly totalPaidOut = signal(0);
  protected readonly collectionPercent = signal(0);
  protected readonly payoutPercent = signal(0);
  protected readonly auditLogs = signal<AuditEntry[]>([]);

  ngOnInit(): void {
    this.api.get<Record<string, unknown>>('/reports').subscribe({
      next: (res) => {
        this.totalCollected.set(Number(res['totalCollected'] ?? res['total_collected'] ?? 0));
        this.totalPaidOut.set(Number(res['totalPaidOut'] ?? res['total_paid_out'] ?? 0));
        this.collectionPercent.set(Number(res['collectionPercent'] ?? 0));
        this.payoutPercent.set(Number(res['payoutPercent'] ?? 0));
      },
      error: () => {},
    });

    this.api.get<AuditEntry[] | { items?: unknown[]; data?: unknown[]; logs?: unknown[] }>('/audit-logs').subscribe({
      next: (res) => {
        const rawList = Array.isArray(res) ? res : (res?.items ?? res?.data ?? res?.logs ?? []);
        this.auditLogs.set(
          rawList.map((item) => {
            const r = item as Record<string, unknown>;
            return {
              id: String(r['id'] ?? ''),
              actor: String(r['actor'] ?? r['actor_name'] ?? 'System'),
              action: String(r['action'] ?? ''),
              entity: String(r['entity'] ?? r['details'] ?? ''),
              timestamp: String(r['timestamp'] ?? r['created_at'] ?? ''),
            };
          })
        );
      },
      error: () => {},
    });
  }

  protected exportCsv(): void {
    const header = 'ID,Actor,Action,Entity,Timestamp\n';
    const rows = this.auditLogs()
      .map((e) => `"${e.id}","${e.actor}","${e.action}","${e.entity}","${e.timestamp}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bisi-audit-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}
