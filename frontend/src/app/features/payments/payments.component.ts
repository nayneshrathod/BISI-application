import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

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
            (click)="openDrawer()"
            class="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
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

      <!-- Filters -->
      <div class="flex flex-wrap gap-3 card-surface p-4">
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
      </div>

      <!-- Ledger Table -->
      <div class="card-surface overflow-hidden">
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
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Amount (₹)</label>
                  <input [(ngModel)]="newAmount" name="amount" type="number" min="1" required class="input-field" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Mode</label>
                  <select [(ngModel)]="newMode" name="mode" class="input-field">
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">UTR / Reference</label>
                <input [(ngModel)]="newRef" name="ref" placeholder="Optional reference number" class="input-field" />
              </div>
              <div class="flex gap-2 pt-4">
                <button type="button" (click)="drawerOpen.set(false)" class="flex-1 btn-secondary">Cancel</button>
                <button type="submit" [disabled]="saving() || !selectedCycleId() || !selectedSlotId()" class="flex-1 btn-primary">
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

  protected readonly statusFilter = signal<string>('ALL');
  protected readonly modeFilter = signal<string>('ALL');
  protected readonly drawerOpen = signal(false);
  protected readonly selectedReceipt = signal<PaymentRecord | null>(null);

  protected readonly selectedCycleId = signal('');
  protected readonly selectedSlotId = signal('');
  protected newAmount = 0;
  protected newMode: PaymentMode = 'UPI';
  protected newRef = '';

  protected readonly cycleSlots = computed(() => {
    const cycle = this.cycles().find((c) => c.id === this.selectedCycleId());
    if (!cycle) return [];
    return this.slots().filter((s) => s.group_id === cycle.groupId);
  });

  protected readonly filteredPayments = computed(() =>
    this.payments().filter((p) => {
      const s = this.statusFilter();
      const m = this.modeFilter();
      return (s === 'ALL' || p.status === s) && (m === 'ALL' || p.mode === m);
    })
  );

  ngOnInit(): void {
    this.loadPayments();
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
    this.saving.set(true);
    this.api
      .post<PaymentRecord>('/payments', {
        cycle_id: this.selectedCycleId(),
        slot_id: this.selectedSlotId(),
        amount_paid: this.newAmount,
        payment_mode: this.newMode,
        utr_reference: this.newRef.trim() || null,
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
