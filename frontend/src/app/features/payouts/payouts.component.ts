import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';

interface PayoutRecord {
  id: string;
  winnerName: string;
  groupName: string;
  cycleNo: number;
  potAmount: number;
  cashAmount: number;
  upiAmount: number;
  bankAmount: number;
  utr: string;
  date: string;
  notes: string;
}

interface PendingWinner {
  id: string;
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

@Component({
  selector: 'app-payouts',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto animate-fade-in">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Split Payouts</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Select a BISI group and eligible winner, verify their payment status, and record split Cash/UPI/Bank payouts.
        </p>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="card-surface p-5">
          <p class="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Target Pool Amount</p>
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

      <!-- Split Payout Recorder (Admin Only) -->
      @if (isAdmin()) {
        <section class="card-surface p-5 space-y-4">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Record Split Payout</h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">BISI Group</label>
            <select
              [ngModel]="selectedGroup()"
              (ngModelChange)="onGroupChange($event)"
              name="groupSelect"
              class="input-field"
            >
              @for (g of groups; track g) {
                <option [value]="g">{{ g }}</option>
              }
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Select Pending Winner / Member</label>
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
          </div>
        </div>

        <!-- Selected Winner Live Status Box -->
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
            ⚠ Split total cannot exceed the Target Pool Amount ({{ targetPool() | currency:'INR':'symbol':'1.0-0' }}).
          </div>
        }

        <form (ngSubmit)="savePayout()" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Cash (₹)</label>
            <input [ngModel]="cashAmount()" (ngModelChange)="cashAmount.set(+$event || 0)" name="cash" type="number" min="0" class="input-field" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">UPI (₹)</label>
            <input [ngModel]="upiAmount()" (ngModelChange)="upiAmount.set(+$event || 0)" name="upi" type="number" min="0" class="input-field" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Bank Transfer (₹)</label>
            <input [ngModel]="bankAmount()" (ngModelChange)="bankAmount.set(+$event || 0)" name="bank" type="number" min="0" class="input-field" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">UTR / Reference</label>
            <input [(ngModel)]="utr" name="utr" placeholder="e.g. HDFCR20261225001" class="input-field" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Notes</label>
            <input [(ngModel)]="notes" name="notes" placeholder="e.g. Paid on draw day" class="input-field" />
          </div>
          <div class="flex items-end">
            <button
              type="submit"
              [disabled]="!selectedWinner() || isOverPot()"
              class="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition-colors"
            >
              Save Payout
            </button>
          </div>
        </form>
        </section>
      }

      <!-- Payout Ledger (Clickable Read-Only) -->
      <section class="card-surface p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Payout Ledger</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400">Click any row to view read-only details</span>
        </div>
        <div class="space-y-3">
          @for (p of payouts(); track p.id) {
            <button
              type="button"
              (click)="viewTarget.set(p)"
              class="w-full text-left p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 hover:border-teal-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors"
            >
              <div>
                <p class="font-semibold text-slate-900 dark:text-white">
                  {{ p.winnerName }} — {{ p.groupName }} (Cycle #{{ p.cycleNo }})
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cash: {{ p.cashAmount | currency:'INR':'symbol':'1.0-0' }} •
                  UPI: {{ p.upiAmount | currency:'INR':'symbol':'1.0-0' }} •
                  Bank: {{ p.bankAmount | currency:'INR':'symbol':'1.0-0' }} •
                  UTR: {{ p.utr }}
                </p>
              </div>
              <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 self-start sm:self-auto">
                {{ p.date }}
              </span>
            </button>
          }
        </div>
      </section>

      <!-- Read-Only Payout Details Modal -->
      @if (viewTarget(); as v) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div class="w-full max-w-md card-surface p-6 shadow-2xl space-y-4">
            <div class="flex items-start justify-between">
              <div>
                <h2 class="text-lg font-bold text-slate-900 dark:text-white">{{ v.winnerName }}</h2>
                <p class="text-xs text-slate-500 dark:text-slate-400">{{ v.groupName }} • Cycle #{{ v.cycleNo }} • {{ v.date }}</p>
              </div>
              <button type="button" (click)="viewTarget.set(null)" class="text-slate-500 hover:text-white px-2">✕</button>
            </div>
            <div class="space-y-2 text-sm">
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Total Pot</span>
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
                <span class="text-slate-500 dark:text-slate-400">UTR / Reference</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ v.utr || '—' }}</span>
              </div>
              <div class="flex justify-between py-1.5">
                <span class="text-slate-500 dark:text-slate-400">Notes</span>
                <span class="font-semibold text-slate-900 dark:text-white text-right">{{ v.notes || '—' }}</span>
              </div>
            </div>
            <button type="button" (click)="viewTarget.set(null)" class="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Close
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class PayoutsComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly groups = ['Diwali Gold BISI', 'Family Savings Circle', 'Pune Tech Friends BISI'];
  protected readonly selectedGroup = signal('Diwali Gold BISI');
  protected readonly selectedWinnerId = signal('pw-1');

  protected readonly allPendingWinners = signal<PendingWinner[]>([
    {
      id: 'pw-1',
      name: 'Sneha Patil',
      slotNo: 2,
      groupName: 'Diwali Gold BISI',
      potAmount: 120000,
      paidCycles: 6,
      totalCycles: 12,
      totalPaid: 60000,
      pendingAmount: 0,
      currentCyclePaid: true,
      lastPaidDate: '05 Dec 2026',
    },
    {
      id: 'pw-2',
      name: 'Amit Deshmukh',
      slotNo: 3,
      groupName: 'Diwali Gold BISI',
      potAmount: 120000,
      paidCycles: 5,
      totalCycles: 12,
      totalPaid: 50000,
      pendingAmount: 10000,
      currentCyclePaid: false,
      lastPaidDate: '05 Nov 2026',
    },
    {
      id: 'pw-3',
      name: 'Priya Joshi',
      slotNo: 5,
      groupName: 'Family Savings Circle',
      potAmount: 200000,
      paidCycles: 3,
      totalCycles: 10,
      totalPaid: 60000,
      pendingAmount: 0,
      currentCyclePaid: true,
      lastPaidDate: '10 Dec 2026',
    },
    {
      id: 'pw-4',
      name: 'Rohan Shinde',
      slotNo: 8,
      groupName: 'Pune Tech Friends BISI',
      potAmount: 150000,
      paidCycles: 8,
      totalCycles: 15,
      totalPaid: 80000,
      pendingAmount: 10000,
      currentCyclePaid: false,
      lastPaidDate: '12 Nov 2026',
    },
  ]);

  protected readonly groupPendingWinners = computed(() =>
    this.allPendingWinners().filter((w) => w.groupName === this.selectedGroup())
  );

  protected readonly selectedWinner = computed(() =>
    this.groupPendingWinners().find((w) => w.id === this.selectedWinnerId()) ?? null
  );

  protected readonly targetPool = computed(() => this.selectedWinner()?.potAmount ?? 120000);
  protected readonly cashAmount = signal(20000);
  protected readonly upiAmount = signal(50000);
  protected readonly bankAmount = signal(50000);
  protected utr = '';
  protected notes = '';

  protected readonly splitTotal = computed(() => this.cashAmount() + this.upiAmount() + this.bankAmount());
  protected readonly remaining = computed(() => this.targetPool() - this.splitTotal());
  protected readonly isOverPot = computed(() => this.splitTotal() > this.targetPool());

  protected readonly viewTarget = signal<PayoutRecord | null>(null);

  protected readonly payouts = signal<PayoutRecord[]>([
    {
      id: 'po-1',
      winnerName: 'Vikram Sawant',
      groupName: 'Diwali Gold BISI',
      cycleNo: 5,
      potAmount: 120000,
      cashAmount: 0,
      upiAmount: 70000,
      bankAmount: 50000,
      utr: 'HDFCR20261206009',
      date: '06 Dec 2026',
      notes: 'Paid on draw day',
    },
    {
      id: 'po-2',
      winnerName: 'Rajesh Kulkarni',
      groupName: 'Diwali Gold BISI',
      cycleNo: 4,
      potAmount: 120000,
      cashAmount: 20000,
      upiAmount: 100000,
      bankAmount: 0,
      utr: 'UPI20261106441',
      date: '06 Nov 2026',
      notes: 'Paid in group meeting',
    },
  ]);

  protected onGroupChange(group: string): void {
    this.selectedGroup.set(group);
    const first = this.allPendingWinners().find((w) => w.groupName === group);
    this.selectedWinnerId.set(first?.id ?? '');
  }

  protected savePayout(): void {
    const w = this.selectedWinner();
    if (!w || this.isOverPot()) return;
    this.payouts.update((list) => [
      {
        id: `po-${Date.now()}`,
        winnerName: w.name,
        groupName: w.groupName,
        cycleNo: 6,
        potAmount: w.potAmount,
        cashAmount: this.cashAmount(),
        upiAmount: this.upiAmount(),
        bankAmount: this.bankAmount(),
        utr: this.utr.trim() || 'PENDING-UTR',
        date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        notes: this.notes.trim() || 'Disbursed via split payout',
      },
      ...list,
    ]);
    this.allPendingWinners.update((list) => list.filter((item) => item.id !== w.id));
    this.selectedWinnerId.set('');
    this.utr = '';
    this.notes = '';
  }
}
