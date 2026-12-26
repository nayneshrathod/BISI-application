import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

interface GroupOption {
  id: string;
  name: string;
}

interface PayoutRecord {
  id: string;
  winnerName: string;
  groupName: string;
  groupId: string;
  cycleNo: number;
  potAmount: number;
  totalPot: number;
  commissionAmount: number;
  cashAmount: number;
  upiAmount: number;
  bankAmount: number;
  utr: string;
  date: string;
  status: string;
  notes: string;
}

interface PendingWinner {
  id: string;
  groupId: string;
  name: string;
  slotNo: number;
  groupName: string;
  potAmount: number;
  paidCycles: number;
  totalCycles: number;
  totalPaid: number;
  pendingAmount: number;
  currentCyclePaid: boolean;
  lastPaidDate: string;
}

interface PayoutsOverviewResponse {
  groups: GroupOption[];
  pendingWinners: PendingWinner[];
  payouts: PayoutRecord[];
}

@Component({
  selector: 'app-payouts',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Split Payouts</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Select a BISI group and member, verify live payment status, and record split Cash/UPI/Bank payouts.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          @if (groups().length > 0) {
            <select
              [ngModel]="selectedGroupId()"
              (ngModelChange)="onGroupChange($event)"
              aria-label="Filter by group"
              class="input-field !w-auto min-w-[170px]"
            >
              @for (g of groups(); track g.id) {
                <option [value]="g.id">{{ g.name }}</option>
              }
            </select>
          }
          @if (isAdmin()) {
            <button
              type="button"
              (click)="editingPayout.set(null); formOpen.set(true)"
              [disabled]="groupPendingWinners().length === 0"
              class="btn-primary px-5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              + Record Split Payout
            </button>
          }
        </div>
      </div>

      @if (errorMsg()) {
        <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {{ errorMsg() }}
        </div>
      }

      <!-- Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="card-surface p-5">
          <p class="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Target Net Pool</p>
          <p class="text-2xl font-bold text-slate-900 dark:text-white mt-1">{{ targetPool() | currency:'INR':'symbol':'1.0-0' }}</p>
        </div>
        <div class="card-surface p-5">
          <p class="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Split Total Entered</p>
          <p
            class="text-2xl font-bold mt-1"
            [class]="isOverPot() ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'"
          >
            {{ splitTotal() | currency:'INR':'symbol':'1.0-0' }}
          </p>
        </div>
        <div class="card-surface p-5">
          <p class="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
            {{ isOverPot() ? 'Exceeded By' : 'Remaining Balance' }}
          </p>
          <p
            class="text-2xl font-bold mt-1"
            [class]="isOverPot()
              ? 'text-rose-600 dark:text-rose-400'
              : remaining() === 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'"
          >
            {{ (remaining() < 0 ? -remaining() : remaining()) | currency:'INR':'symbol':'1.0-0' }}
          </p>
        </div>
      </div>

      <!-- Split Payout Recorder Modal (Admin Only) -->
      @if (isAdmin() && formOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div class="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">Record Split Payout</h2>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="autoFillFromCycle()"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95 cursor-pointer whitespace-nowrap"
                >
                  Auto-fill from Collected
                </button>
                <button type="button" (click)="formOpen.set(false)" class="text-slate-500 hover:text-slate-900 dark:hover:text-white px-2">✕</button>
              </div>
            </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">BISI Group</label>
              <select
                [ngModel]="selectedGroupId()"
                (ngModelChange)="onGroupChange($event)"
                name="groupSelect"
                class="input-field"
              >
                @for (g of groups(); track g.id) {
                  <option [value]="g.id">{{ g.name }}</option>
                } @empty {
                  <option value="">No groups available</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Select Winner / Slot</label>
              @if (editingPayout(); as ep) {
                <div class="input-field flex items-center font-semibold text-[var(--text-primary)] bg-[var(--bg-muted)]">
                  {{ ep.winnerName }} — Cycle #{{ ep.cycleNo }}
                </div>
              } @else {
                <select
                  [ngModel]="selectedWinnerId()"
                  (ngModelChange)="selectedWinnerId.set($event)"
                  name="winnerSelect"
                  class="input-field"
                >
                  <option value="">Choose member...</option>
                  @for (w of groupPendingWinners(); track w.id) {
                    <option [value]="w.id">Slot #{{ w.slotNo }} — {{ w.name }}</option>
                  }
                </select>
              }
            </div>
          </div>

          @if (selectedWinner(); as w) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
              <div>
                <p class="text-slate-500 dark:text-slate-400">Paid Cycles</p>
                <p class="font-bold text-slate-900 dark:text-white mt-0.5">{{ w.paidCycles }} / {{ w.totalCycles }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Total Paid So Far</p>
                <p class="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{{ w.totalPaid | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Pending Dues</p>
                <p class="font-bold mt-0.5" [class]="w.pendingAmount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'">
                  {{ w.pendingAmount | currency:'INR':'symbol':'1.0-0' }}
                </p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">This Cycle Payment</p>
                <p class="font-bold mt-0.5" [class]="w.currentCyclePaid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'">
                  {{ w.currentCyclePaid ? 'Paid (' + w.lastPaidDate + ')' : 'Pending' }}
                </p>
              </div>
            </div>
          }

          @if (isOverPot()) {
            <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              Split total cannot exceed the Target Net Pool ({{ targetPool() | currency:'INR':'symbol':'1.0-0' }}).
            </div>
          }

          <form (ngSubmit)="savePayout()" class="space-y-4">
            <!-- Cash -->
            <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Cash (₹)</label>
                <input [ngModel]="cashAmount()" (ngModelChange)="cashAmount.set(+$event || 0)" name="cash" type="number" min="0" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">Cash Date</label>
                <input [(ngModel)]="cashDate" name="cashDate" type="date" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">Receipt / Ref (optional)</label>
                <input [(ngModel)]="cashRef" name="cashRef" placeholder="Cash receipt no." class="input-field" />
              </div>
            </div>

            <!-- UPI -->
            <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">UPI (₹)</label>
                <input [ngModel]="upiAmount()" (ngModelChange)="upiAmount.set(+$event || 0)" name="upi" type="number" min="0" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">UPI Date</label>
                <input [(ngModel)]="upiDate" name="upiDate" type="date" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">UPI Txn / UTR ID</label>
                <input [(ngModel)]="upiRef" name="upiRef" placeholder="e.g. 423198765432" class="input-field" />
              </div>
            </div>

            <!-- Bank Transfer -->
            <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Bank Transfer (₹)</label>
                <input [ngModel]="bankAmount()" (ngModelChange)="bankAmount.set(+$event || 0)" name="bank" type="number" min="0" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">Bank Date</label>
                <input [(ngModel)]="bankDate" name="bankDate" type="date" class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[var(--text-muted)] mb-1">Bank Txn / UTR ID</label>
                <input [(ngModel)]="bankRef" name="bankRef" placeholder="e.g. NEFT/IMPS Ref" class="input-field" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-[var(--text-secondary)] mb-1">Notes</label>
              <input [(ngModel)]="notes" name="notes" placeholder="Disbursement notes" class="input-field" />
            </div>
            <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700/80">
              <button type="button" (click)="formOpen.set(false)" class="btn-secondary px-6">
                Cancel
              </button>
              <button
                type="submit"
                [disabled]="(!selectedWinner() && !editingPayout()) || isOverPot() || saving()"
                class="btn-primary px-6 whitespace-nowrap"
              >
                {{ saving() ? 'Saving...' : 'Save Payout' }}
              </button>
            </div>
          </form>
          </div>
        </div>
      }

      <!-- Payout Ledger (Clickable Read-Only, Bounded Scroll) -->
      <section class="card-surface p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Payout Ledger</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400">Click any row to view read-only details</span>
        </div>
        <div class="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          @for (p of payouts(); track p.id) {
            <button
              type="button"
              (click)="viewTarget.set(p)"
              class="w-full text-left p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] hover:border-[var(--accent)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors"
            >
              <div>
                <p class="font-semibold text-slate-900 dark:text-white">
                  {{ p.winnerName }} — {{ p.groupName }} (Cycle #{{ p.cycleNo }})
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cash: {{ p.cashAmount | currency:'INR':'symbol':'1.0-0' }} •
                  UPI: {{ p.upiAmount | currency:'INR':'symbol':'1.0-0' }} •
                  Bank: {{ p.bankAmount | currency:'INR':'symbol':'1.0-0' }} •
                  UTR: {{ p.utr || '—' }}
                </p>
              </div>
              <div class="flex items-center gap-2 self-start sm:self-auto">
                <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                  {{ p.status }}
                </span>
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 whitespace-nowrap">
                  {{ p.date }}
                </span>
                @if (isAdmin() && p.status !== 'SETTLED') {
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); editPayout(p)"
                    class="px-3 py-1 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:brightness-105 cursor-pointer"
                  >
                    Edit
                  </button>
                }
              </div>
            </button>
          } @empty {
            <p class="text-sm text-slate-500 py-6 text-center">No payouts recorded yet.</p>
          }
        </div>
      </section>

      <!-- Read-Only Payout Details Modal -->
      @if (viewTarget(); as v) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div class="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div class="flex items-start justify-between">
              <div>
                <h2 class="text-lg font-bold text-slate-900 dark:text-white">{{ v.winnerName }}</h2>
                <p class="text-xs text-slate-500 dark:text-slate-400">{{ v.groupName }} • Cycle #{{ v.cycleNo }} • {{ v.date }}</p>
              </div>
              <button type="button" (click)="viewTarget.set(null)" class="text-slate-500 hover:text-white px-2">✕</button>
            </div>
            <div class="space-y-2 text-sm">
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Net Payout</span>
                <span class="font-bold text-slate-900 dark:text-white">{{ v.potAmount | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Cash Paid</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ v.cashAmount | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">UPI Paid</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ v.upiAmount | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Bank Transfer</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ v.bankAmount | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Total Paid</span>
                <span class="font-bold text-emerald-600 dark:text-emerald-400">{{ (v.cashAmount + v.upiAmount + v.bankAmount) | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Remaining Balance</span>
                <span class="font-bold text-amber-600 dark:text-amber-400">{{ (v.potAmount - (v.cashAmount + v.upiAmount + v.bankAmount)) | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">UTR / Reference</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ v.utr || '—' }}</span>
              </div>
              <div class="flex justify-between py-1.5">
                <span class="text-slate-500 dark:text-slate-400">Notes</span>
                <span class="font-semibold text-slate-900 dark:text-white text-right">{{ v.notes || '—' }}</span>
              </div>
            </div>
            <button type="button" (click)="viewTarget.set(null)" class="w-full btn-secondary">
              Close
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class PayoutsComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());

  protected readonly groups = signal<GroupOption[]>([]);
  protected readonly selectedGroupId = signal('');
  protected readonly selectedWinnerId = signal('');
  protected readonly allPendingWinners = signal<PendingWinner[]>([]);
  protected readonly payouts = signal<PayoutRecord[]>([]);
  protected readonly saving = signal(false);
  protected readonly errorMsg = signal('');

  protected readonly groupPendingWinners = computed(() =>
    this.allPendingWinners().filter((w) => w.groupId === this.selectedGroupId())
  );

  protected readonly selectedWinner = computed(() =>
    this.groupPendingWinners().find((w) => w.id === this.selectedWinnerId()) ?? null
  );

  protected readonly targetPool = computed(() => this.selectedWinner()?.potAmount ?? 0);
  protected readonly cashAmount = signal(0);
  protected readonly upiAmount = signal(0);
  protected readonly bankAmount = signal(0);
  protected utr = '';
  protected notes = '';
  protected cashDate = new Date().toISOString().slice(0, 10);
  protected cashRef = '';
  protected upiDate = new Date().toISOString().slice(0, 10);
  protected upiRef = '';
  protected bankDate = new Date().toISOString().slice(0, 10);
  protected bankRef = '';

  protected readonly splitTotal = computed(() => this.cashAmount() + this.upiAmount() + this.bankAmount());
  protected readonly remaining = computed(() => this.targetPool() - this.splitTotal());
  protected readonly isOverPot = computed(() => this.targetPool() > 0 && this.splitTotal() > this.targetPool());
  protected readonly viewTarget = signal<PayoutRecord | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editingPayout = signal<PayoutRecord | null>(null);

  ngOnInit(): void {
    this.loadPayouts();
  }

  private loadPayouts(): void {
    this.errorMsg.set('');
    this.api.get<PayoutsOverviewResponse>('/payouts').subscribe({
      next: (res) => {
        const groups = Array.isArray(res?.groups) ? res.groups : [];
        const winners = Array.isArray(res?.pendingWinners) ? res.pendingWinners : [];
        const payouts = Array.isArray(res?.payouts) ? res.payouts : [];
        this.groups.set(groups);
        this.allPendingWinners.set(winners);
        this.payouts.set(payouts);
        if (!this.selectedGroupId() && groups.length > 0) {
          const withSlots = groups.find((g) => winners.some((w) => w.groupId === g.id)) ?? groups[0];
          this.selectedGroupId.set(withSlots.id);
          const firstW = winners.find((w) => w.groupId === withSlots.id);
          this.selectedWinnerId.set(firstW?.id ?? '');
        }
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.detail ?? 'Failed to load payouts from server.');
        this.groups.set([]);
        this.allPendingWinners.set([]);
        this.payouts.set([]);
      },
    });
  }

  protected editPayout(p: PayoutRecord): void {
    this.editingPayout.set(p);
    this.selectedGroupId.set(p.groupId);
    this.cashAmount.set(Number(p.cashAmount) || 0);
    this.upiAmount.set(Number(p.upiAmount) || 0);
    this.bankAmount.set(Number(p.bankAmount) || 0);
    this.utr = p.utr || '';
    this.notes = p.notes || '';
    const match = this.allPendingWinners().find((w) => w.groupId === p.groupId);
    if (match) this.selectedWinnerId.set(match.id);
    this.formOpen.set(true);
  }

  protected autoFillFromCycle(): void {
    const gid = this.selectedGroupId();
    const cycleNo = this.editingPayout()?.cycleNo ?? 1;
    if (!gid) return;
    this.api
      .get<{ CASH: number; UPI: number; BANK_TRANSFER: number }>('/payouts/mode-totals', {
        group_id: gid,
        cycle_no: cycleNo,
      })
      .subscribe({
        next: (t) => {
          this.cashAmount.set(Number(t?.CASH ?? 0));
          this.upiAmount.set(Number(t?.UPI ?? 0));
          this.bankAmount.set(Number(t?.BANK_TRANSFER ?? 0));
        },
        error: () => {},
      });
  }

  protected onGroupChange(groupId: string): void {
    this.selectedGroupId.set(groupId);
    const first = this.allPendingWinners().find((w) => w.groupId === groupId);
    this.selectedWinnerId.set(first?.id ?? '');
  }

  protected savePayout(): void {
    if (this.isOverPot() || !this.isAdmin()) return;
    const ep = this.editingPayout();
    const w = this.selectedWinner();
    if (!ep && !w) return;

    const combinedRefs = [this.cashRef, this.upiRef, this.bankRef, this.utr]
      .map((r) => r.trim())
      .filter((r) => r.length > 0);
    const utrValue = Array.from(new Set(combinedRefs)).join(' | ') || null;

    this.saving.set(true);
    this.errorMsg.set('');

    const req$ = ep
      ? this.api.patch<PayoutRecord>(`/payouts/${ep.id}`, {
          cash_amount: this.cashAmount(),
          upi_amount: this.upiAmount(),
          bank_amount: this.bankAmount(),
          utr_reference: utrValue,
          notes: this.notes.trim() || null,
        })
      : this.api.post<PayoutRecord>('/payouts', {
          group_id: w!.groupId,
          winning_slot_id: w!.id,
          cash_amount: this.cashAmount(),
          upi_amount: this.upiAmount(),
          bank_amount: this.bankAmount(),
          utr_reference: utrValue,
          notes: this.notes.trim() || null,
        });

    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.editingPayout.set(null);
        this.cashAmount.set(0);
        this.upiAmount.set(0);
        this.bankAmount.set(0);
        this.cashRef = '';
        this.upiRef = '';
        this.bankRef = '';
        this.utr = '';
        this.notes = '';
        this.formOpen.set(false);
        this.loadPayouts();
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMsg.set(err?.error?.detail ?? 'Failed to save payout.');
      },
    });
  }
}
