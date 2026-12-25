import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';

type PaymentStatus = 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE';
type PaymentMode = 'UPI' | 'CASH' | 'BANK_TRANSFER';

interface PaymentRecord {
  id: string;
  memberName: string;
  slotNo: number;
  groupName: string;
  cycleNo: number;
  amount: number;
  mode: PaymentMode;
  status: PaymentStatus;
  reference: string;
  paidAt: string;
}

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Payments Ledger</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Fast payment entry, status &amp; mode filtering, receipts, and instant WhatsApp share.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="drawerOpen.set(true)"
            class="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            + Record Payment
          </button>
        }
      </div>

      <!-- Filters -->
      <div class="flex flex-wrap gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <select
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event)"
          class="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="PENDING">Pending</option>
          <option value="OVERDUE">Overdue</option>
        </select>

        <select
          [ngModel]="modeFilter()"
          (ngModelChange)="modeFilter.set($event)"
          class="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
        >
          <option value="ALL">All Modes</option>
          <option value="UPI">UPI</option>
          <option value="CASH">Cash</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
        </select>
      </div>

      <!-- Ledger Table -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th class="px-4 py-3">Member</th>
                <th class="px-4 py-3">Group / Cycle</th>
                <th class="px-4 py-3">Amount</th>
                <th class="px-4 py-3">Mode</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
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
                  <td class="px-4 py-3 text-slate-600 dark:text-slate-300">{{ p.mode }}</td>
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
                  <td colspan="6" class="px-4 py-10 text-center text-slate-500">
                    No payments match the selected filters.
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
              <button
                type="button"
                (click)="drawerOpen.set(false)"
                class="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form (ngSubmit)="recordPayment()" class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Member Name</label>
                <input
                  [(ngModel)]="newMember"
                  name="member"
                  required
                  placeholder="e.g. Amit Deshmukh"
                  class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Amount (₹)</label>
                  <input
                    [(ngModel)]="newAmount"
                    name="amount"
                    type="number"
                    min="1"
                    required
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Mode</label>
                  <select
                    [(ngModel)]="newMode"
                    name="mode"
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">UTR / Reference</label>
                <input
                  [(ngModel)]="newRef"
                  name="ref"
                  placeholder="Optional reference number"
                  class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div class="flex gap-2 pt-4">
                <button
                  type="button"
                  (click)="drawerOpen.set(false)"
                  class="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="flex-1 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Save &amp; Notify
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Receipt Preview Modal -->
      @if (selectedReceipt(); as r) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div class="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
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
              <a
                [href]="whatsappUrl(r)"
                target="_blank"
                rel="noopener"
                class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 text-white text-sm font-semibold"
              >
                Share on WhatsApp
              </a>
              <button
                type="button"
                (click)="selectedReceipt.set(null)"
                class="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm dark:text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class PaymentsComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());

  protected readonly payments = signal<PaymentRecord[]>([
    { id: 'pay-0', memberName: 'Nano Member', slotNo: 7, groupName: 'Diwali Gold BISI', cycleNo: 6, amount: 10000, mode: 'UPI', status: 'PAID', reference: 'UPI701293847', paidAt: '2026-12-05' },
    { id: 'pay-0b', memberName: 'Nano Member', slotNo: 3, groupName: 'Family Savings Circle', cycleNo: 3, amount: 20000, mode: 'BANK_TRANSFER', status: 'PENDING', reference: '-', paidAt: '-' },
    { id: 'pay-1', memberName: 'Sneha Patil', slotNo: 2, groupName: 'Diwali Gold BISI', cycleNo: 6, amount: 10000, mode: 'UPI', status: 'PAID', reference: 'UPI401293847', paidAt: '2026-12-25' },
    { id: 'pay-2', memberName: 'Amit Deshmukh', slotNo: 3, groupName: 'Diwali Gold BISI', cycleNo: 6, amount: 5000, mode: 'CASH', status: 'PARTIAL', reference: 'CASH-RCP-88', paidAt: '2026-12-24' },
    { id: 'pay-3', memberName: 'Priya Joshi', slotNo: 5, groupName: 'Family Savings', cycleNo: 3, amount: 20000, mode: 'BANK_TRANSFER', status: 'PAID', reference: 'NEFT9928374', paidAt: '2026-12-22' },
    { id: 'pay-4', memberName: 'Rohan Shinde', slotNo: 8, groupName: 'Pune Tech Friends', cycleNo: 9, amount: 10000, mode: 'UPI', status: 'OVERDUE', reference: '-', paidAt: '-' },
  ]);

  protected readonly statusFilter = signal<string>('ALL');
  protected readonly modeFilter = signal<string>('ALL');
  protected readonly drawerOpen = signal(false);
  protected readonly selectedReceipt = signal<PaymentRecord | null>(null);

  protected newMember = '';
  protected newAmount = 10000;
  protected newMode: PaymentMode = 'UPI';
  protected newRef = '';

  protected readonly filteredPayments = computed(() => {
    const isAdmin = this.isAdmin();
    const myName = this.authStore.userName().toLowerCase();
    return this.payments().filter((p) => {
      if (!isAdmin && p.memberName.toLowerCase() !== myName && !p.memberName.toLowerCase().includes('nano')) {
        return false;
      }
      const s = this.statusFilter();
      const m = this.modeFilter();
      return (s === 'ALL' || p.status === s) && (m === 'ALL' || p.mode === m);
    });
  });

  protected whatsappUrl(p: PaymentRecord): string {
    const msg = `${p.memberName} paid ₹${p.amount.toLocaleString('en-IN')} via ${p.mode} for Cycle #${p.cycleNo} (${p.groupName}) | Ref: ${p.reference}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  protected recordPayment(): void {
    if (!this.newMember.trim()) return;
    const item: PaymentRecord = {
      id: `pay-${Date.now()}`,
      memberName: this.newMember.trim(),
      slotNo: Math.floor(Math.random() * 12) + 1,
      groupName: 'Diwali Gold BISI',
      cycleNo: 6,
      amount: this.newAmount,
      mode: this.newMode,
      status: 'PAID',
      reference: this.newRef.trim() || `TXN-${Date.now().toString().slice(-6)}`,
      paidAt: new Date().toISOString().slice(0, 10),
    };
    this.payments.update((list) => [item, ...list]);
    this.newMember = '';
    this.newRef = '';
    this.drawerOpen.set(false);
  }
}
