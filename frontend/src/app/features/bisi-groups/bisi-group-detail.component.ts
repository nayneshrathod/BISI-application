import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

type DetailTab = 'OVERVIEW' | 'TRANSACTIONS' | 'CYCLES' | 'MEMBERS' | 'DRAWS' | 'PAYOUTS';

interface GroupCycle {
  no: number;
  dueDate: string;
  status: string;
  paid: number;
  totalSlots?: number;
}

interface GroupSlot {
  no: number;
  member: string;
  phone: string;
  won: boolean;
}

interface GroupDraw {
  cycle: number;
  winner: string;
  method: string;
  date: string;
  amount: number;
}

interface GroupPayout {
  id: string;
  member: string;
  details: string;
  status: string;
}

interface GroupTransaction {
  cycleNumber: number;
  dueDate: string;
  slotNumber: number;
  memberName: string;
  amountDue: number;
  amountPaid: number;
  lateFee: number;
  paymentMode: string;
  utrReference: string;
  status: string;
  paidAt: string;
}

interface GroupDetailResponse {
  id?: string;
  name?: string;
  installmentAmount?: number;
  totalSlots?: number;
  poolAmount?: number;
  totalCollected?: number;
  totalPaidOut?: number;
  eligibleSlotsLeft?: number;
  cycles?: GroupCycle[];
  slots?: GroupSlot[];
  draws?: GroupDraw[];
  payouts?: GroupPayout[];
}

@Component({
  selector: 'app-bisi-group-detail',
  standalone: true,
  imports: [CurrencyPipe, RouterLink, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <a routerLink="/bisi-groups" class="text-sm font-medium text-[var(--accent)] hover:underline">
            ← Back to BISI Groups
          </a>
          <h1 class="text-2xl font-bold text-[var(--text-primary)] mt-1">{{ groupName() }}</h1>
          <p class="text-sm text-[var(--text-secondary)]">
            Group ID: <span class="font-mono text-xs">{{ groupId() }}</span> • {{ installmentAmount() | currency:'INR':'symbol':'1.0-0' }}/cycle • {{ totalSlots() }} Slots • Pool {{ poolAmount() | currency:'INR':'symbol':'1.0-0' }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (isAdmin()) {
            <button
              type="button"
              (click)="openAddMemberModal()"
              [disabled]="totalSlots() > 0 && slots().length >= totalSlots()"
              class="btn-secondary disabled:opacity-50"
            >
              + Add Member
            </button>
          }
          <button
            type="button"
            (click)="printGroupPdf()"
            class="btn-secondary"
          >
            Print Group PDF
          </button>
          <a
            routerLink="/lucky-draw"
            class="btn-primary"
          >
            Run Lucky Draw
          </a>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex overflow-x-auto gap-2 border-b border-[var(--border-color)] pb-2">
        @for (tab of tabs; track tab.key) {
          <button
            type="button"
            (click)="activeTab.set(tab.key)"
            class="min-h-[40px] px-4 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            [class]="activeTab() === tab.key
              ? 'bg-[var(--accent)] text-white'
              : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
          >
            {{ tab.label }}
          </button>
        }
      </div>

      <!-- Tab Content -->
      <div class="card-surface p-5">
        @switch (activeTab()) {
          @case ('OVERVIEW') {
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-xs font-medium text-[var(--text-muted)]">Total Collected (All Cycles)</p>
                <p class="text-2xl font-bold font-mono text-[var(--success)] mt-1">{{ totalCollected() | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-xs font-medium text-[var(--text-muted)]">Total Paid Out</p>
                <p class="text-2xl font-bold font-mono text-[var(--info)] mt-1">{{ totalPaidOut() | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-xs font-medium text-[var(--text-muted)]">Eligible Draw Slots Left</p>
                <p class="text-2xl font-bold font-mono text-[var(--warning)] mt-1">{{ eligibleSlotsLeft() }} / {{ totalSlots() }}</p>
              </div>
              <div class="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-xs font-medium text-[var(--text-muted)]">Transactions Recorded</p>
                <p class="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1">{{ transactions().length }}</p>
              </div>
            </div>
          }
          @case ('TRANSACTIONS') {
            <div class="max-h-[460px] overflow-auto">
              <table class="w-full text-left text-sm">
                <thead class="bg-[var(--bg-muted)] text-xs uppercase text-[var(--text-muted)] sticky top-0">
                  <tr>
                    <th class="px-3 py-2.5">Cycle</th>
                    <th class="px-3 py-2.5">Slot / Member</th>
                    <th class="px-3 py-2.5 text-right">Due</th>
                    <th class="px-3 py-2.5 text-right">Paid</th>
                    <th class="px-3 py-2.5">Mode</th>
                    <th class="px-3 py-2.5">UTR / Ref</th>
                    <th class="px-3 py-2.5">Status</th>
                    <th class="px-3 py-2.5">Paid Date</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--border-color)]">
                  @for (t of transactions(); track t.cycleNumber + '-' + t.slotNumber) {
                    <tr class="hover:bg-[var(--bg-muted)]/60">
                      <td class="px-3 py-2.5 font-mono text-xs text-[var(--text-secondary)]">C#{{ t.cycleNumber }}</td>
                      <td class="px-3 py-2.5">
                        <span class="font-medium text-[var(--text-primary)]">{{ t.memberName }}</span>
                        <span class="block text-xs text-[var(--text-muted)]">Slot #{{ t.slotNumber }}</span>
                      </td>
                      <td class="px-3 py-2.5 text-right font-mono text-xs text-[var(--text-secondary)]">{{ t.amountDue | currency:'INR':'symbol':'1.0-0' }}</td>
                      <td class="px-3 py-2.5 text-right font-mono font-semibold text-[var(--success)]">{{ t.amountPaid | currency:'INR':'symbol':'1.0-0' }}</td>
                      <td class="px-3 py-2.5 text-xs text-[var(--text-secondary)]">{{ t.paymentMode }}</td>
                      <td class="px-3 py-2.5 font-mono text-xs text-[var(--text-muted)]">{{ t.utrReference }}</td>
                      <td class="px-3 py-2.5">
                        <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                          {{ t.status }}
                        </span>
                      </td>
                      <td class="px-3 py-2.5 text-xs text-[var(--text-muted)]">{{ t.paidAt }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="8" class="px-3 py-8 text-center text-sm text-[var(--text-muted)]">
                        No payment transactions recorded for this group yet.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @case ('CYCLES') {
            <div class="space-y-3 max-h-[460px] overflow-y-auto">
              @for (cycle of cycles(); track cycle.no) {
                <div class="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                  <div>
                    <p class="font-semibold text-[var(--text-primary)]">Cycle #{{ cycle.no }}</p>
                    <p class="text-xs text-[var(--text-muted)]">Due: {{ cycle.dueDate }}</p>
                  </div>
                  <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                    {{ cycle.status }} ({{ cycle.paid }}/{{ cycle.totalSlots ?? totalSlots() }})
                  </span>
                </div>
              } @empty {
                <p class="text-sm text-[var(--text-muted)] py-4 text-center">No cycles found for this group.</p>
              }
            </div>
          }
          @case ('MEMBERS') {
            <div class="divide-y divide-[var(--border-color)] max-h-[460px] overflow-y-auto">
              @for (slot of slots(); track slot.no) {
                <div class="py-3 flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-[var(--text-primary)]">Slot #{{ slot.no }} — {{ slot.member }}</p>
                    <p class="text-xs text-[var(--text-muted)]">{{ slot.phone }}</p>
                  </div>
                  <span
                    class="text-xs font-semibold px-2.5 py-1 rounded-full"
                    [class]="slot.won
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'"
                  >
                    {{ slot.won ? 'Won Draw' : 'Eligible' }}
                  </span>
                </div>
              } @empty {
                <p class="text-sm text-[var(--text-muted)] py-4 text-center">No member slots found for this group.</p>
              }
            </div>
          }
          @case ('DRAWS') {
            <div class="space-y-3 max-h-[460px] overflow-y-auto">
              @for (draw of draws(); track draw.cycle) {
                <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-[var(--text-primary)]">Cycle #{{ draw.cycle }} Winner: {{ draw.winner }}</p>
                    <p class="text-xs text-[var(--text-muted)]">Method: {{ draw.method }} • {{ draw.date }}</p>
                  </div>
                  <span class="text-sm font-bold font-mono text-[var(--info)]">{{ draw.amount | currency:'INR':'symbol':'1.0-0' }}</span>
                </div>
              } @empty {
                <p class="text-sm text-[var(--text-muted)] py-4 text-center">No lucky draws recorded yet.</p>
              }
            </div>
          }
          @case ('PAYOUTS') {
            <div class="space-y-3 max-h-[460px] overflow-y-auto">
              @for (payout of payouts(); track payout.id) {
                <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-[var(--text-primary)]">{{ payout.member }}</p>
                    <p class="text-xs text-[var(--text-muted)]">{{ payout.details }}</p>
                  </div>
                  <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                    {{ payout.status }}
                  </span>
                </div>
              } @empty {
                <p class="text-sm text-[var(--text-muted)] py-4 text-center">No payouts recorded yet.</p>
              }
            </div>
          }
        }
      </div>
      <!-- Add Member to Group Modal (Admin Only) -->
      @if (addMemberOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div class="card-surface w-full max-w-md p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-[var(--text-primary)]">Add Member to {{ groupName() }}</h2>
              <button type="button" (click)="addMemberOpen.set(false)" class="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xl leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-[var(--text-secondary)]">
              Slots filled: {{ slots().length }} / {{ totalSlots() }} • Select an existing member or enter a new one.
            </p>
            @if (addMemberError()) {
              <div class="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                {{ addMemberError() }}
              </div>
            }
            <div>
              <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Pick Existing Member (optional)</label>
              <select class="input-field" (change)="onPickExistingMember($event)">
                <option value="">— Create new or pick existing —</option>
                @for (m of existingMembers(); track m.phone) {
                  <option [value]="m.phone">{{ m.full_name }} ({{ m.phone }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Full Name *</label>
              <input type="text" [(ngModel)]="newMemberName" placeholder="e.g. Rahul Patil" class="input-field" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Phone *</label>
              <input type="text" [(ngModel)]="newMemberPhone" placeholder="e.g. 9876543210" class="input-field" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Email (optional)</label>
              <input type="email" [(ngModel)]="newMemberEmail" placeholder="e.g. rahul@example.com" class="input-field" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="addMemberOpen.set(false)" class="btn-secondary">Cancel</button>
              <button type="button" (click)="submitAddMember()" [disabled]="addingMember()" class="btn-primary">
                {{ addingMember() ? 'Adding...' : 'Assign to Group' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class BisiGroupDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());

  protected readonly addMemberOpen = signal(false);
  protected readonly addingMember = signal(false);
  protected readonly addMemberError = signal('');
  protected readonly existingMembers = signal<Array<{ full_name: string; phone: string; email: string }>>([]);
  protected newMemberName = '';
  protected newMemberPhone = '';
  protected newMemberEmail = '';

  protected readonly groupId = signal(this.route.snapshot.paramMap.get('id') ?? '');
  protected readonly activeTab = signal<DetailTab>('OVERVIEW');
  protected readonly groupName = signal('BISI Group');
  protected readonly installmentAmount = signal(0);
  protected readonly totalSlots = signal(0);
  protected readonly poolAmount = signal(0);
  protected readonly totalCollected = signal(0);
  protected readonly totalPaidOut = signal(0);
  protected readonly eligibleSlotsLeft = signal(0);

  protected readonly tabs: { key: DetailTab; label: string }[] = [
    { key: 'OVERVIEW', label: 'Overview' },
    { key: 'TRANSACTIONS', label: 'Transactions' },
    { key: 'CYCLES', label: 'Cycles' },
    { key: 'MEMBERS', label: 'Members / Slots' },
    { key: 'DRAWS', label: 'Draws' },
    { key: 'PAYOUTS', label: 'Payouts' },
  ];

  protected readonly cycles = signal<GroupCycle[]>([]);
  protected readonly slots = signal<GroupSlot[]>([]);
  protected readonly draws = signal<GroupDraw[]>([]);
  protected readonly payouts = signal<GroupPayout[]>([]);
  protected readonly transactions = signal<GroupTransaction[]>([]);
  private fullReport: Record<string, unknown> | null = null;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.groupId.set(id);

    this.api.get<GroupDetailResponse>(`/groups/${id}`).subscribe({
      next: (data) => {
        if (!data) return;
        this.groupName.set(data.name ?? 'BISI Group');
        this.installmentAmount.set(data.installmentAmount ?? 0);
        this.totalSlots.set(data.totalSlots ?? 0);
        this.poolAmount.set(data.poolAmount ?? 0);
        this.totalCollected.set(data.totalCollected ?? 0);
        this.totalPaidOut.set(data.totalPaidOut ?? 0);
        this.eligibleSlotsLeft.set(data.eligibleSlotsLeft ?? 0);
        this.cycles.set(Array.isArray(data.cycles) ? data.cycles : []);
        this.slots.set(Array.isArray(data.slots) ? data.slots : []);
        this.draws.set(Array.isArray(data.draws) ? data.draws : []);
        this.payouts.set(Array.isArray(data.payouts) ? data.payouts : []);
      },
      error: () => {
        this.cycles.set([]);
        this.slots.set([]);
        this.draws.set([]);
        this.payouts.set([]);
      },
    });

    this.api.get<Record<string, unknown>>(`/reports/groups/${id}`).subscribe({
      next: (res) => {
        this.fullReport = res;
        if (Array.isArray(res['transactions'])) {
          this.transactions.set(res['transactions'] as GroupTransaction[]);
        }
      },
      error: () => {},
    });
  }

  private fmtInr(val: number): string {
    return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN');
  }

  protected openAddMemberModal(): void {
    this.addMemberError.set('');
    this.newMemberName = '';
    this.newMemberPhone = '';
    this.newMemberEmail = '';
    this.addMemberOpen.set(true);
    this.api.get<Array<Record<string, unknown>>>('/slots').subscribe({
      next: (rows) => {
        const currentPhones = new Set(this.slots().map((s) => String(s.phone ?? '').trim()));
        const seen = new Set<string>();
        const list: Array<{ full_name: string; phone: string; email: string }> = [];
        for (const r of Array.isArray(rows) ? rows : []) {
          const phone = String(r['phone'] ?? '').trim();
          if (!phone || seen.has(phone) || currentPhones.has(phone)) continue;
          seen.add(phone);
          list.push({
            full_name: String(r['memberName'] ?? ''),
            phone,
            email: String(r['email'] ?? ''),
          });
        }
        this.existingMembers.set(list);
      },
      error: () => {},
    });
  }

  protected onPickExistingMember(event: Event): void {
    const phone = (event.target as HTMLSelectElement).value;
    const found = this.existingMembers().find((m) => m.phone === phone);
    if (found) {
      this.newMemberName = found.full_name;
      this.newMemberPhone = found.phone;
      this.newMemberEmail = found.email;
    }
  }

  protected submitAddMember(): void {
    const name = this.newMemberName.trim();
    const phone = this.newMemberPhone.trim();
    if (!name || !phone) {
      this.addMemberError.set('Full name and phone are required.');
      return;
    }
    this.addingMember.set(true);
    this.addMemberError.set('');
    this.api
      .post('/slots/add-member', {
        full_name: name,
        phone,
        email: this.newMemberEmail.trim() || null,
        group_id: this.groupId(),
      })
      .subscribe({
        next: () => {
          this.addingMember.set(false);
          this.addMemberOpen.set(false);
          this.ngOnInit();
        },
        error: (err) => {
          this.addingMember.set(false);
          this.addMemberError.set(err?.error?.detail ?? 'Failed to add member to group.');
        },
      });
  }

  protected printGroupPdf(): void {
    const id = this.groupId();
    if (!id) return;
    if (this.fullReport) {
      this.renderGroupPdf(this.fullReport);
      return;
    }
    this.api.get<Record<string, unknown>>(`/reports/groups/${id}`).subscribe({
      next: (res) => {
        this.fullReport = res;
        this.renderGroupPdf(res);
      },
      error: () => alert('Failed to load group report for printing.'),
    });
  }

  private renderGroupPdf(res: Record<string, unknown>): void {
    const win = window.open('', '_blank', 'width=980,height=780');
    if (!win) {
      alert('Please allow popups to open the printable A4 PDF view.');
      return;
    }
    const g = (res['group'] ?? {}) as Record<string, unknown>;
    const s = (res['summary'] ?? {}) as Record<string, unknown>;
    const members = (res['members'] ?? []) as Array<Record<string, unknown>>;
    const txs = (res['transactions'] ?? []) as Array<Record<string, unknown>>;
    const draws = (res['draws'] ?? []) as Array<Record<string, unknown>>;
    const payouts = (res['payouts'] ?? []) as Array<Record<string, unknown>>;
    const stamp = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const membersHtml = members
      .map((m) => `<tr><td class="num">#${m['slotNumber']}</td><td><strong>${m['memberName']}</strong></td><td>${m['phone']}</td><td>${m['hasWon'] ? 'WON' : 'ELIGIBLE'}</td><td class="num">${m['cyclesPaid']}</td><td class="num">${this.fmtInr(Number(m['totalDue']))}</td><td class="num" style="color:#059669">${this.fmtInr(Number(m['totalPaid']))}</td><td class="num" style="color:#d97706">${this.fmtInr(Number(m['totalPending']))}</td></tr>`)
      .join('');
    const txHtml = txs
      .map((t) => `<tr><td class="num">C#${t['cycleNumber']}</td><td>${t['dueDate']}</td><td class="num">#${t['slotNumber']}</td><td>${t['memberName']}</td><td class="num">${this.fmtInr(Number(t['amountDue']))}</td><td class="num">${this.fmtInr(Number(t['amountPaid']))}</td><td>${t['paymentMode']}</td><td style="font-family:monospace;font-size:9px">${t['utrReference']}</td><td>${t['status']}</td><td>${t['paidAt']}</td></tr>`)
      .join('');
    const drawsHtml = draws
      .map((d) => `<tr><td class="num">Cycle #${d['cycleNumber']}</td><td class="num">Slot #${d['slotNumber']}</td><td><strong>${d['winnerName']}</strong></td><td>${d['drawType']}</td><td>${d['drawnAt']}</td></tr>`)
      .join('');
    const payoutsHtml = payouts
      .map((p) => `<tr><td class="num">C#${p['cycleNumber']}</td><td><strong>${p['winnerName']}</strong></td><td class="num">${this.fmtInr(Number(p['cashAmount']))}</td><td class="num">${this.fmtInr(Number(p['upiAmount']))}</td><td class="num">${this.fmtInr(Number(p['bankAmount']))}</td><td class="num"><strong>${this.fmtInr(Number(p['netPayout']))}</strong></td><td style="font-family:monospace;font-size:9px">${p['utrReference']}</td><td>${p['disbursedAt']}</td></tr>`)
      .join('');

    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${g['name'] ?? 'Group Report'} — BISI Manager</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, system-ui, sans-serif; color: #0f172a; background: #f1f5f9; padding: 20px; font-size: 11px; }
  .toolbar { max-width: 210mm; margin: 0 auto 12px; display: flex; justify-content: space-between; align-items: center; }
  .toolbar button { background: #059669; color: #fff; border: 0; padding: 9px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; }
  .sheet { max-width: 210mm; margin: 0 auto; background: #fff; border-radius: 10px; overflow: hidden; box-shadow: 0 10px 30px rgba(15,23,42,.12); }
  .banner { background: linear-gradient(135deg,#059669,#047857); color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; }
  .banner h1 { margin: 0 0 4px; font-size: 19px; }
  .content { padding: 18px 22px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
  .kpi .l { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .kpi .v { font-family: monospace; font-size: 15px; font-weight: 700; margin-top: 3px; }
  h2 { font-size: 12px; margin: 14px 0 6px; padding-bottom: 3px; border-bottom: 2px solid #059669; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 8px; }
  th { background: #f1f5f9; text-align: left; padding: 5px 6px; font-size: 9px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; }
  td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .num { text-align: right; font-family: monospace; }
  @media print { body { background: #fff; padding: 0; } .toolbar { display: none !important; } .sheet { box-shadow: none; max-width: none; } }
</style></head><body>
  <div class="toolbar"><span style="font-weight:600">A4 Group Report Preview</span><button onclick="window.print()">Print / Save as PDF</button></div>
  <div class="sheet">
    <div class="banner"><div><h1>${g['name'] ?? 'BISI Group'}</h1><div>${g['frequency']} • ${g['totalSlots']} slots • ${this.fmtInr(Number(g['installmentAmount'] ?? 0))}/slot • Started ${g['startDate']}</div></div><div style="text-align:right;font-size:10px"><strong>BISI Manager</strong><br>Generated: ${stamp}</div></div>
    <div class="content">
      <div class="kpis">
        <div class="kpi"><div class="l">Collected</div><div class="v" style="color:#059669">${this.fmtInr(Number(s['totalCollected'] ?? 0))}</div></div>
        <div class="kpi"><div class="l">Paid Out</div><div class="v" style="color:#0284c7">${this.fmtInr(Number(s['totalPaidOut'] ?? 0))}</div></div>
        <div class="kpi"><div class="l">Pending</div><div class="v" style="color:#d97706">${this.fmtInr(Number(s['totalPending'] ?? 0))}</div></div>
        <div class="kpi"><div class="l">Balance</div><div class="v">${this.fmtInr(Number(s['balance'] ?? 0))}</div></div>
      </div>
      <h2>Members &amp; Slots (${members.length})</h2>
      <table><thead><tr><th class="num">Slot</th><th>Member</th><th>Phone</th><th>Draw</th><th class="num">Paid Cyc</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Pending</th></tr></thead><tbody>${membersHtml || '<tr><td colspan="8">No members.</td></tr>'}</tbody></table>
      <h2>Lucky Draw Winners (${draws.length})</h2>
      <table><thead><tr><th class="num">Cycle</th><th class="num">Slot</th><th>Winner</th><th>Type</th><th>Date</th></tr></thead><tbody>${drawsHtml || '<tr><td colspan="5">No draws yet.</td></tr>'}</tbody></table>
      <h2>Winner Payouts (${payouts.length})</h2>
      <table><thead><tr><th class="num">Cycle</th><th>Winner</th><th class="num">Cash</th><th class="num">UPI</th><th class="num">Bank</th><th class="num">Net</th><th>UTR</th><th>Date</th></tr></thead><tbody>${payoutsHtml || '<tr><td colspan="8">No payouts yet.</td></tr>'}</tbody></table>
      <h2>All Cycle Transactions (${txs.length})</h2>
      <table><thead><tr><th class="num">Cyc</th><th>Due</th><th class="num">Slot</th><th>Member</th><th class="num">Due ₹</th><th class="num">Paid ₹</th><th>Mode</th><th>UTR</th><th>Status</th><th>Paid Date</th></tr></thead><tbody>${txHtml || '<tr><td colspan="10">No transactions yet.</td></tr>'}</tbody></table>
    </div>
  </div>
</body></html>`);
    win.document.close();
  }
}
