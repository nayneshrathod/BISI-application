import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  timestamp: string;
}

interface GroupReportRow {
  id: string;
  name: string;
  status: string;
  frequency: string;
  totalSlots: number;
  installmentAmount: number;
  cyclesCreated: number;
  drawsDone: number;
  totalDue: number;
  totalCollected: number;
  pendingAmount: number;
  pendingEntries: number;
  totalPaidOut: number;
  balance: number;
}

interface PayoutReportRow {
  id: string;
  groupName: string;
  cycleNumber: number;
  winnerName: string;
  netPayout: number;
  cashAmount: number;
  upiAmount: number;
  bankAmount: number;
  utrReference: string;
  status: string;
  disbursedAt: string;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    @media print {
      @page {
        size: A4 portrait;
        margin: 12mm;
      }
      :host {
        display: block;
        background: #ffffff !important;
        color: #0f172a !important;
      }
      .no-print {
        display: none !important;
      }
      .print-only {
        display: block !important;
      }
      .card-surface {
        background: #ffffff !important;
        border: 1px solid #cbd5e1 !important;
        box-shadow: none !important;
        break-inside: avoid;
      }
      table {
        font-size: 10px !important;
      }
      th, td {
        padding: 4px 6px !important;
        color: #0f172a !important;
      }
    }
    .print-only {
      display: none;
    }
  `],
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <!-- Print-only A4 Header -->
      <div class="print-only border-b-2 border-slate-900 pb-3 mb-4">
        <div class="flex items-start justify-between">
          <div>
            <h1 class="text-xl font-bold text-slate-900">BISI Manager — Complete Financial &amp; Audit Report</h1>
            <p class="text-xs text-slate-600">Generated on {{ generatedAt | date:'dd MMM yyyy, hh:mm a' }}</p>
          </div>
          <div class="text-right text-xs text-slate-600">
            <p class="font-semibold">A4 Summary Statement</p>
            <p>All amounts in INR (₹)</p>
          </div>
        </div>
      </div>

      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 class="text-2xl font-bold text-[var(--text-primary)]">Reports &amp; Audit Log</h1>
          <p class="text-sm text-[var(--text-secondary)]">
            Complete group-wise financial summary, payout ledger, audit trail, CSV export, and A4 PDF print.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" (click)="openAllRecordsPdf()" class="btn-primary">
            Download / Print All PDF
          </button>
          <button type="button" (click)="exportCsv()" class="btn-secondary">
            Export CSV
          </button>
        </div>
      </div>

      <!-- Summary KPI Cards -->
      @defer (on idle) {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="card-surface p-5">
            <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Total Collected</p>
            <p class="text-2xl font-bold font-mono text-[var(--success)] mt-1">
              {{ totalCollected() | currency:'INR':'symbol':'1.0-0' }}
            </p>
            <div class="w-full h-2 bg-[var(--bg-muted)] rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-[var(--success)] transition-all" [style.width.%]="collectionPercent()"></div>
            </div>
            <p class="text-xs text-[var(--text-muted)] mt-1.5">{{ collectionPercent() }}% of total due</p>
          </div>

          <div class="card-surface p-5">
            <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Total Paid Out</p>
            <p class="text-2xl font-bold font-mono text-[var(--info)] mt-1">
              {{ totalPaidOut() | currency:'INR':'symbol':'1.0-0' }}
            </p>
            <div class="w-full h-2 bg-[var(--bg-muted)] rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-[var(--info)] transition-all" [style.width.%]="payoutPercent()"></div>
            </div>
            <p class="text-xs text-[var(--text-muted)] mt-1.5">{{ payoutPercent() }}% of net pots</p>
          </div>

          <div class="card-surface p-5">
            <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Pending Dues</p>
            <p class="text-2xl font-bold font-mono text-[var(--warning)] mt-1">
              {{ totalPending() | currency:'INR':'symbol':'1.0-0' }}
            </p>
            <p class="text-xs text-[var(--text-muted)] mt-3">Total due: {{ totalDue() | currency:'INR':'symbol':'1.0-0' }}</p>
          </div>

          <div class="card-surface p-5">
            <p class="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Cash in Hand / Balance</p>
            <p
              class="text-2xl font-bold font-mono mt-1"
              [class]="(totalCollected() - totalPaidOut()) >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'"
            >
              {{ (totalCollected() - totalPaidOut()) | currency:'INR':'symbol':'1.0-0' }}
            </p>
            <p class="text-xs text-[var(--text-muted)] mt-3">
              {{ (totalCollected() - totalPaidOut()) >= 0 ? 'Available for upcoming payout' : 'Payout exceeds collected dues' }}
            </p>
          </div>
        </div>
      } @placeholder {
        <div class="h-28 rounded-2xl skeleton-shimmer"></div>
      }

      <!-- Group-Wise Financial Summary -->
      <section class="card-surface overflow-hidden">
        <div class="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Group-Wise Financial Summary</h2>
          <span class="text-xs font-medium text-[var(--text-muted)]">{{ groupReports().length }} groups</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th class="px-4 py-3">Group</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3">Cycles / Draws</th>
                <th class="px-4 py-3 text-right">Total Due</th>
                <th class="px-4 py-3 text-right">Collected</th>
                <th class="px-4 py-3 text-right">Pending</th>
                <th class="px-4 py-3 text-right">Paid Out</th>
                <th class="px-4 py-3 text-right">Balance</th>
                <th class="px-4 py-3 text-right no-print">PDF</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-color)]">
              @for (g of groupReports(); track g.id) {
                <tr class="hover:bg-[var(--bg-muted)]/60">
                  <td class="px-4 py-3">
                    <p class="font-semibold text-[var(--text-primary)]">{{ g.name }}</p>
                    <p class="text-xs text-[var(--text-muted)]">{{ g.frequency }} • {{ g.totalSlots }} slots • {{ g.installmentAmount | currency:'INR':'symbol':'1.0-0' }}/slot</p>
                  </td>
                  <td class="px-4 py-3">
                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                      {{ g.status }}
                    </span>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {{ g.cyclesCreated }} / {{ g.drawsDone }}
                  </td>
                  <td class="px-4 py-3 text-right font-mono text-[var(--text-primary)] whitespace-nowrap">{{ g.totalDue | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono text-[var(--success)] whitespace-nowrap">{{ g.totalCollected | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono text-[var(--warning)] whitespace-nowrap">{{ g.pendingAmount | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono text-[var(--info)] whitespace-nowrap">{{ g.totalPaidOut | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono font-semibold whitespace-nowrap" [class]="g.balance >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'">
                    {{ g.balance | currency:'INR':'symbol':'1.0-0' }}
                  </td>
                  <td class="px-4 py-3 text-right no-print whitespace-nowrap">
                    <button
                      type="button"
                      (click)="openGroupPdf(g.id)"
                      class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors touch-compact cursor-pointer"
                    >
                      Group PDF
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9" class="px-4 py-8 text-center text-sm text-[var(--text-muted)]">No BISI groups found.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Winner Payout Disbursement Report -->
      <section class="card-surface overflow-hidden">
        <div class="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Winner Payout Disbursement Report</h2>
          <span class="text-xs font-medium text-[var(--text-muted)]">{{ payoutReports().length }} payouts</span>
        </div>
        <div class="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)] sticky top-0">
              <tr>
                <th class="px-4 py-3">Winner</th>
                <th class="px-4 py-3">Group / Cycle</th>
                <th class="px-4 py-3 text-right">Cash</th>
                <th class="px-4 py-3 text-right">UPI</th>
                <th class="px-4 py-3 text-right">Bank</th>
                <th class="px-4 py-3 text-right">Net Payout</th>
                <th class="px-4 py-3">UTR / Ref</th>
                <th class="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-color)]">
              @for (p of payoutReports(); track p.id) {
                <tr class="hover:bg-[var(--bg-muted)]/60">
                  <td class="px-4 py-3 font-medium text-[var(--text-primary)]">{{ p.winnerName }}</td>
                  <td class="px-4 py-3 text-[var(--text-secondary)]">
                    {{ p.groupName }} <span class="text-xs text-[var(--text-muted)]">(C#{{ p.cycleNumber }})</span>
                  </td>
                  <td class="px-4 py-3 text-right font-mono text-xs text-[var(--text-secondary)]">{{ p.cashAmount | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono text-xs text-[var(--text-secondary)]">{{ p.upiAmount | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono text-xs text-[var(--text-secondary)]">{{ p.bankAmount | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 text-right font-mono font-semibold text-[var(--text-primary)]">{{ p.netPayout | currency:'INR':'symbol':'1.0-0' }}</td>
                  <td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{{ p.utrReference }}</td>
                  <td class="px-4 py-3 text-xs text-[var(--text-muted)]">{{ p.disbursedAt }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="px-4 py-8 text-center text-sm text-[var(--text-muted)]">No payouts recorded yet.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Transparent Audit Log Table -->
      <section class="card-surface overflow-hidden">
        <div class="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Audit Trail</h2>
          <span class="text-xs font-medium text-[var(--text-muted)]">{{ auditLogs().length }} entries</span>
        </div>
        <div class="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)] sticky top-0">
              <tr>
                <th class="px-4 py-3">Actor</th>
                <th class="px-4 py-3">Action</th>
                <th class="px-4 py-3">Entity</th>
                <th class="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-color)]">
              @for (entry of auditLogs(); track entry.id) {
                <tr class="hover:bg-[var(--bg-muted)]/60">
                  <td class="px-4 py-3 font-medium text-[var(--text-primary)]">{{ entry.actor }}</td>
                  <td class="px-4 py-3">
                    <span class="px-2 py-0.5 rounded-md bg-[var(--bg-muted)] text-xs font-mono text-[var(--text-secondary)]">
                      {{ entry.action }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-[var(--text-secondary)]">{{ entry.entity }}</td>
                  <td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{{ entry.timestamp }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4" class="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                    No audit log entries recorded yet.
                  </td>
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

  protected readonly generatedAt = new Date();
  protected readonly totalCollected = signal(0);
  protected readonly totalDue = signal(0);
  protected readonly totalPending = signal(0);
  protected readonly totalPaidOut = signal(0);
  protected readonly collectionPercent = signal(0);
  protected readonly payoutPercent = signal(0);
  protected readonly groupReports = signal<GroupReportRow[]>([]);
  protected readonly payoutReports = signal<PayoutReportRow[]>([]);
  protected readonly auditLogs = signal<AuditEntry[]>([]);

  ngOnInit(): void {
    this.api.get<Record<string, unknown>>('/reports').subscribe({
      next: (res) => {
        this.totalCollected.set(Number(res['totalCollected'] ?? res['total_collected'] ?? 0));
        this.totalDue.set(Number(res['totalDue'] ?? res['total_due'] ?? 0));
        this.totalPending.set(Number(res['totalPending'] ?? 0));
        this.totalPaidOut.set(Number(res['totalPaidOut'] ?? res['total_paid_out'] ?? 0));
        this.collectionPercent.set(Number(res['collectionPercent'] ?? 0));
        this.payoutPercent.set(Number(res['payoutPercent'] ?? 0));
        if (Array.isArray(res['groups'])) {
          this.groupReports.set(res['groups'] as GroupReportRow[]);
        }
        if (Array.isArray(res['payouts'])) {
          this.payoutReports.set(res['payouts'] as PayoutReportRow[]);
        }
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

  protected printA4(): void {
    this.openAllRecordsPdf();
  }

  private fmtInr(val: number): string {
    return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN');
  }

  private pdfShell(title: string, subtitle: string, bodyHtml: string): void {
    const win = window.open('', '_blank', 'width=980,height=780');
    if (!win) {
      alert('Please allow popups to open the printable A4 PDF view.');
      return;
    }
    const stamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title} — BISI Manager</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      padding: 20px;
      font-size: 12px;
      line-height: 1.45;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    .toolbar button {
      background: #059669;
      color: #fff;
      border: 0;
      padding: 10px 18px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .toolbar .close-btn { background: #334155; }
    .sheet {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
    }
    .banner {
      background: linear-gradient(135deg, #059669, #047857);
      color: #ffffff;
      padding: 20px 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .banner h1 { margin: 0 0 4px; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .banner p { margin: 0; font-size: 12px; opacity: 0.9; }
    .banner .meta { text-align: right; font-size: 11px; opacity: 0.92; }
    .content { padding: 20px 24px; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi .label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.04em; }
    .kpi .value { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 16px; font-weight: 700; margin-top: 4px; color: #0f172a; }
    .kpi .green { color: #059669; }
    .kpi .blue { color: #0284c7; }
    .kpi .amber { color: #d97706; }
    .kpi .red { color: #dc2626; }
    h2 {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin: 18px 0 8px;
      padding-bottom: 4px;
      border-bottom: 2px solid #059669;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 10.5px;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      text-align: left;
      padding: 6px 8px;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid #cbd5e1;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-family: "JetBrains Mono", ui-monospace, monospace; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
      background: #d1fae5;
      color: #065f46;
    }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .badge-red { background: #fee2e2; color: #991b1b; }
    .footer {
      border-top: 1px solid #e2e8f0;
      padding: 10px 24px;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      background: #f8fafc;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; max-width: none; }
      h2 { break-after: avoid; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-weight:600;color:#334155;">A4 Print Preview — Click Print / Save as PDF</span>
    <div style="display:flex;gap:8px;">
      <button onclick="window.print()">Print / Save as PDF</button>
      <button class="close-btn" onclick="window.close()">Close</button>
    </div>
  </div>
  <div class="sheet">
    <div class="banner">
      <div>
        <h1>${title}</h1>
        <p>${subtitle}</p>
      </div>
      <div class="meta">
        <div><strong>BISI Manager</strong></div>
        <div>Generated: ${stamp}</div>
        <div>Currency: INR (₹)</div>
      </div>
    </div>
    <div class="content">${bodyHtml}</div>
    <div class="footer">
      <span>BISI Manager — Official Financial Statement</span>
      <span>Computer-generated A4 Report • 100% Transparent Ledger</span>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  }

  protected openAllRecordsPdf(): void {
    const balance = this.totalCollected() - this.totalPaidOut();
    const groupsHtml = this.groupReports()
      .map(
        (g) => `<tr>
          <td><strong>${g.name}</strong><br><span style="color:#64748b;font-size:9px">${g.frequency} • ${g.totalSlots} slots</span></td>
          <td><span class="badge">${g.status}</span></td>
          <td class="num">${g.cyclesCreated} / ${g.drawsDone}</td>
          <td class="num">${this.fmtInr(g.totalDue)}</td>
          <td class="num" style="color:#059669">${this.fmtInr(g.totalCollected)}</td>
          <td class="num" style="color:#d97706">${this.fmtInr(g.pendingAmount)}</td>
          <td class="num" style="color:#0284c7">${this.fmtInr(g.totalPaidOut)}</td>
          <td class="num" style="color:${g.balance >= 0 ? '#059669' : '#dc2626'}"><strong>${this.fmtInr(g.balance)}</strong></td>
        </tr>`
      )
      .join('');

    const payoutsHtml = this.payoutReports()
      .map(
        (p) => `<tr>
          <td><strong>${p.winnerName}</strong></td>
          <td>${p.groupName} (C#${p.cycleNumber})</td>
          <td class="num">${this.fmtInr(p.cashAmount)}</td>
          <td class="num">${this.fmtInr(p.upiAmount)}</td>
          <td class="num">${this.fmtInr(p.bankAmount)}</td>
          <td class="num"><strong>${this.fmtInr(p.netPayout)}</strong></td>
          <td style="font-family:monospace;font-size:9px">${p.utrReference}</td>
          <td>${p.disbursedAt}</td>
        </tr>`
      )
      .join('');

    const auditHtml = this.auditLogs()
      .map(
        (a) => `<tr>
          <td>${a.actor}</td>
          <td style="font-family:monospace;font-size:9px">${a.action}</td>
          <td>${a.entity}</td>
          <td>${a.timestamp}</td>
        </tr>`
      )
      .join('');

    const body = `
      <div class="kpis">
        <div class="kpi"><div class="label">Total Collected</div><div class="value green">${this.fmtInr(this.totalCollected())}</div></div>
        <div class="kpi"><div class="label">Total Paid Out</div><div class="value blue">${this.fmtInr(this.totalPaidOut())}</div></div>
        <div class="kpi"><div class="label">Pending Dues</div><div class="value amber">${this.fmtInr(this.totalPending())}</div></div>
        <div class="kpi"><div class="label">Cash / Balance</div><div class="value ${balance >= 0 ? 'green' : 'red'}">${this.fmtInr(balance)}</div></div>
      </div>
      <h2>Group-Wise Financial Summary (${this.groupReports().length} Groups)</h2>
      <table>
        <thead><tr><th>Group</th><th>Status</th><th class="num">Cycles/Draws</th><th class="num">Due</th><th class="num">Collected</th><th class="num">Pending</th><th class="num">Paid Out</th><th class="num">Balance</th></tr></thead>
        <tbody>${groupsHtml || '<tr><td colspan="8">No groups found.</td></tr>'}</tbody>
      </table>
      <h2>Winner Payout Disbursements (${this.payoutReports().length})</h2>
      <table>
        <thead><tr><th>Winner</th><th>Group</th><th class="num">Cash</th><th class="num">UPI</th><th class="num">Bank</th><th class="num">Net</th><th>UTR</th><th>Date</th></tr></thead>
        <tbody>${payoutsHtml || '<tr><td colspan="8">No payouts recorded.</td></tr>'}</tbody>
      </table>
      <h2>Audit Trail (${this.auditLogs().length})</h2>
      <table>
        <thead><tr><th>Actor</th><th>Action</th><th>Entity</th><th>Timestamp</th></tr></thead>
        <tbody>${auditHtml || '<tr><td colspan="4">No audit entries recorded.</td></tr>'}</tbody>
      </table>
    `;
    this.pdfShell('Complete Financial & Audit Report', 'All BISI groups, payouts, and audit logs', body);
  }

  protected openGroupPdf(groupId: string): void {
    this.api.get<Record<string, unknown>>(`/reports/groups/${groupId}`).subscribe({
      next: (res) => {
        const g = (res['group'] ?? {}) as Record<string, unknown>;
        const s = (res['summary'] ?? {}) as Record<string, unknown>;
        const members = (res['members'] ?? []) as Array<Record<string, unknown>>;
        const txs = (res['transactions'] ?? []) as Array<Record<string, unknown>>;
        const draws = (res['draws'] ?? []) as Array<Record<string, unknown>>;
        const payouts = (res['payouts'] ?? []) as Array<Record<string, unknown>>;

        const membersHtml = members
          .map(
            (m) => `<tr>
              <td class="num">#${m['slotNumber']}</td>
              <td><strong>${m['memberName']}</strong></td>
              <td>${m['phone']}</td>
              <td><span class="badge ${m['hasWon'] ? '' : 'badge-warn'}">${m['hasWon'] ? 'WON' : 'ELIGIBLE'}</span></td>
              <td class="num">${m['cyclesPaid']}</td>
              <td class="num">${this.fmtInr(Number(m['totalDue']))}</td>
              <td class="num" style="color:#059669">${this.fmtInr(Number(m['totalPaid']))}</td>
              <td class="num" style="color:#d97706">${this.fmtInr(Number(m['totalPending']))}</td>
            </tr>`
          )
          .join('');

        const drawsHtml = draws
          .map(
            (d) => `<tr>
              <td class="num">Cycle #${d['cycleNumber']}</td>
              <td class="num">Slot #${d['slotNumber']}</td>
              <td><strong>${d['winnerName']}</strong></td>
              <td>${d['drawType']}</td>
              <td>${d['drawnAt']}</td>
            </tr>`
          )
          .join('');

        const payoutsHtml = payouts
          .map(
            (p) => `<tr>
              <td class="num">C#${p['cycleNumber']}</td>
              <td><strong>${p['winnerName']}</strong></td>
              <td class="num">${this.fmtInr(Number(p['cashAmount']))}</td>
              <td class="num">${this.fmtInr(Number(p['upiAmount']))}</td>
              <td class="num">${this.fmtInr(Number(p['bankAmount']))}</td>
              <td class="num"><strong>${this.fmtInr(Number(p['netPayout']))}</strong></td>
              <td style="font-family:monospace;font-size:9px">${p['utrReference']}</td>
              <td>${p['disbursedAt']}</td>
            </tr>`
          )
          .join('');

        const txHtml = txs
          .map((t) => {
            const st = String(t['status']);
            const cls = st === 'PAID' ? 'badge' : st === 'LATE' ? 'badge badge-red' : 'badge badge-warn';
            return `<tr>
              <td class="num">C#${t['cycleNumber']}</td>
              <td>${t['dueDate']}</td>
              <td class="num">#${t['slotNumber']}</td>
              <td>${t['memberName']}</td>
              <td class="num">${this.fmtInr(Number(t['amountDue']))}</td>
              <td class="num">${this.fmtInr(Number(t['amountPaid']))}</td>
              <td>${t['paymentMode']}</td>
              <td style="font-family:monospace;font-size:9px">${t['utrReference']}</td>
              <td><span class="${cls}">${st}</span></td>
              <td>${t['paidAt']}</td>
            </tr>`;
          })
          .join('');

        const bal = Number(s['balance'] ?? 0);
        const body = `
          <div class="kpis">
            <div class="kpi"><div class="label">Total Collected</div><div class="value green">${this.fmtInr(Number(s['totalCollected'] ?? 0))}</div></div>
            <div class="kpi"><div class="label">Total Paid Out</div><div class="value blue">${this.fmtInr(Number(s['totalPaidOut'] ?? 0))}</div></div>
            <div class="kpi"><div class="label">Pending Dues</div><div class="value amber">${this.fmtInr(Number(s['totalPending'] ?? 0))}</div></div>
            <div class="kpi"><div class="label">Balance</div><div class="value ${bal >= 0 ? 'green' : 'red'}">${this.fmtInr(bal)}</div></div>
          </div>
          <h2>Members &amp; Slots (${members.length})</h2>
          <table>
            <thead><tr><th class="num">Slot</th><th>Member</th><th>Phone</th><th>Draw</th><th class="num">Paid Cyc</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Pending</th></tr></thead>
            <tbody>${membersHtml || '<tr><td colspan="8">No members.</td></tr>'}</tbody>
          </table>
          <h2>Lucky Draw Winners (${draws.length})</h2>
          <table>
            <thead><tr><th class="num">Cycle</th><th class="num">Slot</th><th>Winner</th><th>Type</th><th>Date</th></tr></thead>
            <tbody>${drawsHtml || '<tr><td colspan="5">No draws yet.</td></tr>'}</tbody>
          </table>
          <h2>Winner Payouts (${payouts.length})</h2>
          <table>
            <thead><tr><th class="num">Cycle</th><th>Winner</th><th class="num">Cash</th><th class="num">UPI</th><th class="num">Bank</th><th class="num">Net</th><th>UTR</th><th>Date</th></tr></thead>
            <tbody>${payoutsHtml || '<tr><td colspan="8">No payouts yet.</td></tr>'}</tbody>
          </table>
          <h2>All Cycle Transactions (${txs.length})</h2>
          <table>
            <thead><tr><th class="num">Cyc</th><th>Due</th><th class="num">Slot</th><th>Member</th><th class="num">Due ₹</th><th class="num">Paid ₹</th><th>Mode</th><th>UTR</th><th>Status</th><th>Paid Date</th></tr></thead>
            <tbody>${txHtml || '<tr><td colspan="10">No transactions yet.</td></tr>'}</tbody>
          </table>
        `;
        this.pdfShell(
          String(g['name'] ?? 'BISI Group Report'),
          `${g['frequency']} • ${g['totalSlots']} slots • ${this.fmtInr(Number(g['installmentAmount'] ?? 0))}/slot • Started ${g['startDate']}`,
          body
        );
      },
      error: () => alert('Failed to load group report details.'),
    });
  }

  protected exportCsv(): void {
    const sections: string[] = [];

    sections.push('GROUP-WISE FINANCIAL SUMMARY');
    sections.push('Group,Status,Frequency,Slots,Cycles,Draws,Total Due,Collected,Pending,Paid Out,Balance');
    for (const g of this.groupReports()) {
      sections.push(
        `"${g.name}","${g.status}","${g.frequency}",${g.totalSlots},${g.cyclesCreated},${g.drawsDone},${g.totalDue},${g.totalCollected},${g.pendingAmount},${g.totalPaidOut},${g.balance}`
      );
    }

    sections.push('\nWINNER PAYOUT DISBURSEMENT REPORT');
    sections.push('Winner,Group,Cycle,Cash,UPI,Bank,Net Payout,UTR,Date');
    for (const p of this.payoutReports()) {
      sections.push(
        `"${p.winnerName}","${p.groupName}",${p.cycleNumber},${p.cashAmount},${p.upiAmount},${p.bankAmount},${p.netPayout},"${p.utrReference}","${p.disbursedAt}"`
      );
    }

    sections.push('\nAUDIT TRAIL');
    sections.push('ID,Actor,Action,Entity,Timestamp');
    for (const e of this.auditLogs()) {
      sections.push(`"${e.id}","${e.actor}","${e.action}","${e.entity}","${e.timestamp}"`);
    }

    const blob = new Blob([sections.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bisi-full-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}
