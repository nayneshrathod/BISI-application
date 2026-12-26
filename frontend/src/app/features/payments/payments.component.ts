import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';
import { AutoAnimateDirective } from '../../shared/directives/auto-animate.directive';

type PaymentStatus = 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE';
type PaymentMode = 'UPI' | 'CASH' | 'BANK_TRANSFER';

interface PaymentRecord {
  id: string;
  cycle_id: string;
  slot_id: string;
  memberName: string;
  slotNo: number;
  groupName: string;
  cycleNo: number;
  amount: number;
  mode: string;
  status: PaymentStatus;
  reference: string;
  paidAt: string;
  notes?: string;
}

interface CycleOption {
  id: string;
  groupId: string;
  groupName: string;
  cycleNumber: number;
}

interface SlotOption {
  id: string;
  group_id: string;
  slotNo: number;
  memberName: string;
  installment: number;
}

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CurrencyPipe, FormsModule, AutoAnimateDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-[calc(100vh-112px)] flex flex-col gap-4 overflow-hidden">
      <div class="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Payments Ledger</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Fast payment entry, status &amp; mode filtering, receipts, and instant WhatsApp share.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="openDrawer()"
            class="btn-primary"
          >
            + Record Payment
          </button>
        }
      </div>

      @if (errorMsg()) {
        <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {{ errorMsg() }}
        </div>
      }

      <!-- Filters: Group, Cycle, Status, Mode, Search -->
      <div class="shrink-0 card-surface p-4 flex flex-wrap items-center gap-3">
        <select [ngModel]="groupFilter()" (ngModelChange)="onGroupFilterChange($event)" class="input-field !w-auto min-w-[180px]">
          <option value="ALL">All Groups</option>
          @for (g of groupOptions(); track g) {
            <option [value]="g">{{ g }}</option>
          }
        </select>

        <select [ngModel]="cycleFilter()" (ngModelChange)="cycleFilter.set($event)" class="input-field !w-auto min-w-[130px]">
          <option value="ALL">All Cycles</option>
          @for (c of cycleOptions(); track c) {
            <option [value]="c">Cycle #{{ c }}</option>
          }
        </select>

        <select [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)" class="input-field !w-auto">
          <option value="ALL">All Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="PENDING">Pending</option>
          <option value="OVERDUE">Overdue</option>
        </select>

        <select [ngModel]="modeFilter()" (ngModelChange)="modeFilter.set($event)" class="input-field !w-auto">
          <option value="ALL">All Modes</option>
          <option value="UPI">UPI</option>
          <option value="CASH">Cash</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
        </select>

        <input
          type="search"
          [ngModel]="searchTerm()"
          (ngModelChange)="searchTerm.set($event)"
          placeholder="Search member or ref..."
          class="input-field !w-auto flex-1 min-w-[170px]"
        />

        <div class="ml-auto flex items-center gap-3 text-xs font-medium text-[var(--text-secondary)]">
          <span>{{ filteredPayments().length }} records</span>
          <span class="font-mono font-bold text-[var(--accent)]">{{ filteredTotal() | currency:'INR':'symbol':'1.0-0' }}</span>
        </div>
      </div>

      <!-- Ledger Table (Fills remaining viewport height, sticky header) -->
      <div class="card-surface flex-1 min-h-0 flex flex-col overflow-hidden">
        <div class="flex-1 min-h-0 overflow-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-[var(--bg-muted)] text-xs uppercase text-[var(--text-muted)] sticky top-0 z-10">
              <tr>
                <th class="px-4 py-3">Member</th>
                <th class="px-4 py-3">Group / Cycle</th>
                <th class="px-4 py-3">Amount</th>
                <th class="px-4 py-3">Mode</th>
                <th class="px-4 py-3">UTR / Ref</th>
                <th class="px-4 py-3">Paid Date</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody [appAutoAnimate] class="divide-y divide-[var(--border-color)]">
              @for (p of filteredPayments(); track p.id) {
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td class="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {{ p.memberName }}
                    <span class="block text-xs text-slate-500">Slot #{{ p.slotNo }}</span>
                  </td>
                  <td class="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {{ p.groupName }}
                    <span class="block text-xs text-slate-500">Cycle #{{ p.cycleNo }}</span>
                  </td>
                  <td class="px-4 py-3 font-bold text-slate-900 dark:text-white">
                    {{ p.amount | currency:'INR':'symbol':'1.0-0' }}
                  </td>
                  <td class="px-4 py-3 text-slate-600 dark:text-slate-300">
                    @if (p.notes) {
                      <div class="text-xs whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">{{ p.notes }}</div>
                    } @else {
                      {{ p.mode || '—' }}
                    }
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{{ p.reference || '—' }}</td>
                  <td class="px-4 py-3 text-xs text-[var(--text-muted)] whitespace-nowrap">{{ p.paidAt || '—' }}</td>
                  <td class="px-4 py-3">
                    <span
                      class="text-xs font-semibold px-2.5 py-1 rounded-full"
                      [class]="{
                        'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300': p.status === 'PAID',
                        'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300': p.status === 'PARTIAL',
                        'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300': p.status === 'PENDING',
                        'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300': p.status === 'OVERDUE'
                      }"
                    >
                      {{ p.status }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      (click)="selectedReceipt.set(p)"
                      class="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Receipt
                    </button>
                    <a
                      [href]="whatsappUrl(p)"
                      target="_blank"
                      rel="noopener"
                      class="min-h-[36px] inline-flex items-center px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      WhatsApp
                    </a>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="px-4 py-10 text-center text-slate-500">
                    No payments found.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Fast Payment Entry Drawer -->
      @if (drawerOpen()) {
        <div class="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div class="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 shadow-2xl border-l border-slate-200 dark:border-slate-800">
            <div class="flex items-center justify-between mb-6">
              <h2 class="text-xl font-bold text-slate-900 dark:text-white">Record Payment</h2>
              <button type="button" (click)="drawerOpen.set(false)" class="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
            </div>

            <form (ngSubmit)="recordPayment()" class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Group / Cycle</label>
                <select [ngModel]="selectedCycleId()" (ngModelChange)="onCycleSelect($event)" name="cycleId" required class="input-field">
                  <option value="">Select cycle...</option>
                  @for (c of cycles(); track c.id) {
                    <option [value]="c.id">{{ c.groupName }} — Cycle #{{ c.cycleNumber }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Member / Slot</label>
                <select [ngModel]="selectedSlotId()" (ngModelChange)="onSlotSelect($event)" name="slotId" required class="input-field">
                  <option value="">Select slot...</option>
                  @for (s of cycleSlots(); track s.id) {
                    <option [value]="s.id">Slot #{{ s.slotNo }} — {{ s.memberName }}</option>
                  }
                </select>
              </div>
              @if (selectedSlotSummary(); as ss) {
                <div class="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] text-xs">
                  <div>
                    <p class="text-[var(--text-muted)]">Installment</p>
                    <p class="font-bold font-mono text-[var(--text-primary)] mt-0.5">{{ ss.installment | currency:'INR':'symbol':'1.0-0' }}</p>
                  </div>
                  <div>
                    <p class="text-[var(--text-muted)]">Paid So Far</p>
                    <p class="font-bold font-mono text-[var(--success)] mt-0.5">{{ ss.paid | currency:'INR':'symbol':'1.0-0' }}</p>
                  </div>
                  <div>
                    <p class="text-[var(--text-muted)]">Remaining</p>
                    <p class="font-bold font-mono mt-0.5" [class]="ss.remaining > 0 ? 'text-[var(--warning)]' : 'text-[var(--success)]'">
                      {{ ss.remaining | currency:'INR':'symbol':'1.0-0' }}
                    </p>
                  </div>
                </div>
              }
              <!-- Split Payment Entry: Cash / UPI / Bank Transfer (each with Date & Ref) -->
              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] space-y-2">
                <p class="text-xs font-semibold text-[var(--text-secondary)]">Cash</p>
                <div class="grid grid-cols-3 gap-2">
                  <input [ngModel]="cashAmt()" (ngModelChange)="onCashChange($event)" name="cashAmt" type="number" min="0" placeholder="₹ 0" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="cashDate" name="cashDate" type="date" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="cashRef" name="cashRef" placeholder="Ref (opt)" class="input-field !min-h-[38px] text-xs" />
                </div>
              </div>

              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] space-y-2">
                <p class="text-xs font-semibold text-[var(--text-secondary)]">UPI</p>
                <div class="grid grid-cols-3 gap-2">
                  <input [ngModel]="upiAmt()" (ngModelChange)="onUpiChange($event)" name="upiAmt" type="number" min="0" placeholder="₹ 0" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="upiDate" name="upiDate" type="date" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="upiRef" name="upiRef" placeholder="UTR / Txn ID" class="input-field !min-h-[38px] text-xs" />
                </div>
              </div>

              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] space-y-2">
                <p class="text-xs font-semibold text-[var(--text-secondary)]">Bank Transfer</p>
                <div class="grid grid-cols-3 gap-2">
                  <input [ngModel]="bankAmt()" (ngModelChange)="bankAmt.set(+$event || 0)" name="bankAmt" type="number" min="0" placeholder="₹ 0" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="bankDate" name="bankDate" type="date" class="input-field !min-h-[38px] text-xs" />
                  <input [(ngModel)]="bankRef" name="bankRef" placeholder="NEFT / IMPS Ref" class="input-field !min-h-[38px] text-xs" />
                </div>
              </div>

              <div class="flex items-center justify-between text-xs px-1">
                <span class="text-[var(--text-muted)]">Split Total Entered</span>
                <span class="font-bold font-mono text-[var(--accent)]">{{ splitPaymentTotal() | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>

              @if (selectedSlotSummary(); as ss) {
                @if (ss.remaining === 0) {
                  <div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    ✓ This cycle is already fully paid ({{ ss.installment | currency:'INR':'symbol':'1.0-0' }}).
                  </div>
                } @else if (splitPaymentTotal() > ss.remaining) {
                  <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    Split total ({{ splitPaymentTotal() | currency:'INR':'symbol':'1.0-0' }}) cannot exceed remaining due ({{ ss.remaining | currency:'INR':'symbol':'1.0-0' }}).
                  </div>
                }
              }

              <div class="flex gap-2 pt-2">
                <button type="button" (click)="drawerOpen.set(false)" class="flex-1 btn-secondary">Cancel</button>
                <button type="submit" [disabled]="saving() || !selectedCycleId() || !selectedSlotId() || splitPaymentTotal() <= 0 || isOverRemaining()" class="flex-1 btn-primary">
                  {{ saving() ? 'Saving...' : 'Save & Notify' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Receipt Preview Modal -->
      @if (selectedReceipt(); as r) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div class="w-full max-w-sm card-surface p-6 shadow-2xl">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-bold text-slate-900 dark:text-white">Payment Receipt</h3>
              <button type="button" (click)="selectedReceipt.set(null)" class="min-h-[36px] min-w-[36px] text-slate-500">✕</button>
            </div>
            <div class="space-y-2 text-sm border-y border-dashed border-slate-300 dark:border-slate-700 py-4">
              <div class="flex justify-between"><span class="text-slate-500">Member</span><span class="font-semibold dark:text-white">{{ r.memberName }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Group</span><span class="font-semibold dark:text-white">{{ r.groupName }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Cycle</span><span class="font-semibold dark:text-white">#{{ r.cycleNo }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Amount</span><span class="font-bold text-emerald-600">{{ r.amount | currency:'INR':'symbol':'1.0-0' }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Mode</span><span class="font-semibold dark:text-white">{{ r.mode }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Ref</span><span class="font-mono text-xs dark:text-slate-200">{{ r.reference }}</span></div>
            </div>
            <div class="flex gap-2 mt-4">
              <a [href]="whatsappUrl(r)" target="_blank" rel="noopener" class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 text-white text-sm font-semibold">
                Share on WhatsApp
              </a>
              <button type="button" (click)="selectedReceipt.set(null)" class="min-h-[44px] px-4 btn-secondary">Close</button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class PaymentsComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());

  protected readonly payments = signal<PaymentRecord[]>([]);
  protected readonly cycles = signal<CycleOption[]>([]);
  protected readonly slots = signal<SlotOption[]>([]);
  protected readonly errorMsg = signal('');
  protected readonly saving = signal(false);

  protected readonly groupFilter = signal<string>('ALL');
  protected readonly cycleFilter = signal<string>('ALL');
  protected readonly statusFilter = signal<string>('ALL');
  protected readonly modeFilter = signal<string>('ALL');
  protected readonly searchTerm = signal<string>('');
  protected readonly drawerOpen = signal(false);
  protected readonly selectedReceipt = signal<PaymentRecord | null>(null);

  protected readonly selectedCycleId = signal('');
  protected readonly selectedSlotId = signal('');
  protected newAmount = 0;
  protected newMode: PaymentMode = 'UPI';
  protected newRef = '';
  protected newPaidDate = new Date().toISOString().slice(0, 10);
  protected readonly cashAmt = signal(0);
  protected cashDate = new Date().toISOString().slice(0, 10);
  protected cashRef = '';
  protected readonly upiAmt = signal(0);
  protected upiDate = new Date().toISOString().slice(0, 10);
  protected upiRef = '';
  protected readonly bankAmt = signal(0);
  protected bankDate = new Date().toISOString().slice(0, 10);
  protected bankRef = '';
  protected readonly splitPaymentTotal = computed(
    () => (Number(this.cashAmt()) || 0) + (Number(this.upiAmt()) || 0) + (Number(this.bankAmt()) || 0)
  );
  protected readonly isOverRemaining = computed(() => {
    const ss = this.selectedSlotSummary();
    if (!ss) return false;
    return this.splitPaymentTotal() > ss.remaining;
  });

  protected readonly groupOptions = computed(() => {
    const names = new Set<string>();
    for (const c of this.cycles()) if (c.groupName) names.add(c.groupName);
    for (const p of this.payments()) if (p.groupName) names.add(p.groupName);
    return Array.from(names).sort();
  });

  protected readonly cycleOptions = computed(() => {
    const gf = this.groupFilter();
    const nums = new Set<string>();
    for (const c of this.cycles()) {
      if (gf === 'ALL' || c.groupName === gf) nums.add(String(c.cycleNumber));
    }
    for (const p of this.payments()) {
      if (gf === 'ALL' || p.groupName === gf) nums.add(String(p.cycleNo));
    }
    return Array.from(nums).sort((a, b) => Number(a) - Number(b));
  });

  protected readonly cycleSlots = computed(() => {
    const cycle = this.cycles().find((c) => c.id === this.selectedCycleId());
    if (!cycle) return [];
    const paidSlotIds = new Set(
      this.payments()
        .filter((p) => p.cycle_id === cycle.id && p.status === 'PAID')
        .map((p) => p.slot_id)
    );
    return this.slots().filter(
      (s) => s.group_id === cycle.groupId && !paidSlotIds.has(s.id)
    );
  });

  protected readonly selectedSlotSummary = computed(() => {
    const cycleId = this.selectedCycleId();
    const slotId = this.selectedSlotId();
    if (!cycleId || !slotId) return null;
    const slot = this.slots().find((s) => s.id === slotId);
    const installment = Number(slot?.installment ?? 0);
    const paid = this.payments()
      .filter((p) => p.cycle_id === cycleId && p.slot_id === slotId)
      .reduce((sum, p) => sum + Number(p.amount ?? 0), 0);
    return {
      installment,
      paid,
      remaining: Math.max(0, installment - paid),
    };
  });

  protected readonly filteredPayments = computed(() => {
    const g = this.groupFilter();
    const c = this.cycleFilter();
    const s = this.statusFilter();
    const m = this.modeFilter();
    const q = this.searchTerm().trim().toLowerCase();
    return this.payments().filter((p) => {
      const matchG = g === 'ALL' || p.groupName === g;
      const matchC = c === 'ALL' || String(p.cycleNo) === c;
      const matchS = s === 'ALL' || p.status === s;
      const matchM = m === 'ALL' || p.mode === m;
      const matchQ =
        !q ||
        p.memberName.toLowerCase().includes(q) ||
        p.groupName.toLowerCase().includes(q) ||
        (p.reference || '').toLowerCase().includes(q);
      return matchG && matchC && matchS && matchM && matchQ;
    });
  });

  protected readonly filteredTotal = computed(() =>
    this.filteredPayments().reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );

  protected onGroupFilterChange(value: string): void {
    this.groupFilter.set(value);
    this.cycleFilter.set('ALL');
  }

  ngOnInit(): void {
    this.loadPayments();
    this.api.get<CycleOption[]>('/cycles').subscribe({
      next: (rows) => this.cycles.set(Array.isArray(rows) ? rows : []),
      error: () => {},
    });
  }

  private loadPayments(): void {
    this.errorMsg.set('');
    this.api.get<PaymentRecord[]>('/payments').subscribe({
      next: (rows) => this.payments.set(Array.isArray(rows) ? rows : []),
      error: (err) => {
        this.errorMsg.set(err?.error?.detail ?? 'Failed to load payments.');
        this.payments.set([]);
      },
    });
  }

  protected openDrawer(): void {
    this.drawerOpen.set(true);
    if (this.cycles().length === 0) {
      this.api.get<CycleOption[]>('/cycles').subscribe({
        next: (rows) => {
          this.cycles.set(Array.isArray(rows) ? rows : []);
          if (!this.selectedCycleId() && rows?.length > 0) {
            this.selectedCycleId.set(rows[0].id);
          }
        },
        error: () => {},
      });
    }
    if (this.slots().length === 0) {
      this.api.get<SlotOption[]>('/slots').subscribe({
        next: (rows) => this.slots.set(Array.isArray(rows) ? rows : []),
        error: () => {},
      });
    }
  }

  protected onCashChange(val: number | string): void {
    const cash = Math.max(0, +val || 0);
    this.cashAmt.set(cash);
    const ss = this.selectedSlotSummary();
    if (!ss) return;
    const rem = Math.max(0, ss.remaining - cash);
    const halfUpi = Math.floor(rem / 2);
    this.upiAmt.set(halfUpi);
    this.bankAmt.set(rem - halfUpi);
  }

  protected onUpiChange(val: number | string): void {
    const upi = Math.max(0, +val || 0);
    this.upiAmt.set(upi);
    const ss = this.selectedSlotSummary();
    if (!ss) return;
    const rem = Math.max(0, ss.remaining - (Number(this.cashAmt()) || 0) - upi);
    this.bankAmt.set(rem);
  }

  protected onCycleSelect(cycleId: string): void {
    this.selectedCycleId.set(cycleId);
    this.selectedSlotId.set('');
  }

  protected onSlotSelect(slotId: string): void {
    this.selectedSlotId.set(slotId);
    const slot = this.slots().find((s) => s.id === slotId);
    if (slot) this.newAmount = slot.installment;
  }

  protected whatsappUrl(p: PaymentRecord): string {
    const msg = `${p.memberName} paid ₹${p.amount.toLocaleString('en-IN')} via ${p.mode} for Cycle #${p.cycleNo} (${p.groupName}) | Ref: ${p.reference}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  protected recordPayment(): void {
    if (!this.selectedCycleId() || !this.selectedSlotId() || !this.isAdmin()) return;
    const entries: Array<{ mode: PaymentMode; amount: number; date: string; ref: string }> = [];
    if ((Number(this.cashAmt()) || 0) > 0) {
      entries.push({ mode: 'CASH', amount: Number(this.cashAmt()), date: this.cashDate, ref: this.cashRef.trim() });
    }
    if ((Number(this.upiAmt()) || 0) > 0) {
      entries.push({ mode: 'UPI', amount: Number(this.upiAmt()), date: this.upiDate, ref: this.upiRef.trim() });
    }
    if ((Number(this.bankAmt()) || 0) > 0) {
      entries.push({ mode: 'BANK_TRANSFER', amount: Number(this.bankAmt()), date: this.bankDate, ref: this.bankRef.trim() });
    }
    if (entries.length === 0) return;

    this.saving.set(true);
    let idx = 0;
    const sendNext = () => {
      if (idx >= entries.length) {
        this.saving.set(false);
        this.drawerOpen.set(false);
        this.cashAmt.set(0);
        this.upiAmt.set(0);
        this.bankAmt.set(0);
        this.cashRef = '';
        this.upiRef = '';
        this.bankRef = '';
        this.loadPayments();
        return;
      }
      const e = entries[idx++];
      this.api
        .post<PaymentRecord>('/payments', {
          cycle_id: this.selectedCycleId(),
          slot_id: this.selectedSlotId(),
          amount_paid: e.amount,
          payment_mode: e.mode,
          utr_reference: e.ref || null,
          paid_at: e.date ? `${e.date}T12:00:00Z` : undefined,
        })
        .subscribe({
          next: () => sendNext(),
          error: (err) => {
            this.saving.set(false);
            this.errorMsg.set(err?.error?.detail ?? `Failed to save ${e.mode} payment.`);
          },
        });
    };
    sendNext();
    return;
    this.api
      .post<PaymentRecord>('/payments', {
        cycle_id: this.selectedCycleId(),
        slot_id: this.selectedSlotId(),
        amount_paid: this.newAmount,
        payment_mode: this.newMode,
        utr_reference: this.newRef.trim() || null,
        paid_at: this.newPaidDate ? `${this.newPaidDate}T12:00:00Z` : undefined,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.newRef = '';
          this.drawerOpen.set(false);
          this.loadPayments();
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMsg.set(err?.error?.detail ?? 'Failed to save payment.');
        },
      });
  }
}
