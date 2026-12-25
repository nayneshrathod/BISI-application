import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';

interface DrawSlot {
  slotNo: number;
  memberName: string;
}

interface DrawHistory {
  id: string;
  cycleNo: number;
  winnerName: string;
  slotNo: number;
  method: 'IN_APP_RANDOM' | 'MANUAL_OFFLINE';
  date: string;
  totalPot: number;
  cashAmount: number;
  upiAmount: number;
  bankAmount: number;
  utrReference: string;
  notes: string;
  payoutStatus: 'PENDING' | 'PARTIAL' | 'SETTLED';
}

@Component({
  selector: 'app-lucky-draw',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Lucky Draw Studio</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Run a cryptographically fair random draw from eligible (non-winning) slots or record an offline draw.
        </p>
      </div>

      <!-- Overall Draw Breakdown KPI Strip -->
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div class="card-surface p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Draws</p>
          <p class="text-2xl font-bold text-slate-900 dark:text-white mt-1">{{ totalSlots }}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ bisiStartDate }} → {{ bisiEndDate() }}</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Completed</p>
          <p class="text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1">{{ history().length }}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ overallProgress() }}% done</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Online Draws</p>
          <p class="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{{ onlineDrawsCount() }}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">In-App Random</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Offline Draws</p>
          <p class="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{{ offlineDrawsCount() }}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Manual Entry</p>
        </div>
        <div class="card-surface p-4 col-span-2 sm:col-span-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Remaining</p>
          <p class="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{{ remainingOverallDraws() }}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Slots left to draw</p>
        </div>
      </div>

      <!-- Draw Date Gate & Admin Override Banner -->
      <div class="card-surface p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Scheduled Draw Date (Cycle #6)
          </p>
          <p class="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {{ scheduledDrawDate() }}
            <span
              class="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full"
              [class]="canRunDraw()
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'"
            >
              {{ canRunDraw() ? 'Draw Enabled' : 'Locked until draw date' }}
            </span>
          </p>
        </div>
        @if (isAdmin()) {
          <div class="flex flex-wrap items-center gap-3">
            <input
              type="date"
              [ngModel]="scheduledDrawDate()"
              (ngModelChange)="scheduledDrawDate.set($event)"
              class="input-field !w-auto text-sm"
            />
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                [ngModel]="manualOverride()"
                (ngModelChange)="manualOverride.set($event)"
                class="w-4 h-4 accent-teal-600"
              />
              Manual Override (Enable Early)
            </label>
          </div>
        }
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Spin Wheel (Deferred heavy view) -->
        <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col items-center">
          <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4 self-start">Eligible Slots Wheel</h2>

          @defer (on idle) {
            <div class="relative w-64 h-64 flex items-center justify-center mb-5">
              <!-- Pointer -->
              <div class="absolute -top-2 z-10 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[18px] border-t-rose-600"></div>
              <svg
                viewBox="0 0 200 200"
                class="w-60 h-60 transition-transform duration-[2800ms] ease-out"
                [style.transform]="'rotate(' + wheelRotation() + 'deg)'"
              >
                @for (slot of eligibleSlots(); track slot.slotNo; let i = $index) {
                  <circle
                    cx="100"
                    cy="100"
                    r="90"
                    fill="none"
                    [attr.stroke]="wheelColors[i % wheelColors.length]"
                    stroke-width="20"
                    [attr.stroke-dasharray]="(565 / eligibleSlots().length) + ' 565'"
                    [attr.stroke-dashoffset]="-(i * (565 / eligibleSlots().length))"
                  />
                }
                <circle cx="100" cy="100" r="70" class="fill-white dark:fill-slate-900" />
                <text x="100" y="96" text-anchor="middle" class="fill-slate-900 dark:fill-white text-xs font-bold">
                  {{ spinning() ? 'Spinning...' : 'Ready' }}
                </text>
                <text x="100" y="114" text-anchor="middle" class="fill-indigo-600 dark:fill-indigo-400 text-[10px] font-semibold">
                  {{ eligibleSlots().length }} Eligible
                </text>
              </svg>
            </div>
          } @placeholder {
            <div class="w-60 h-60 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse mb-5 flex items-center justify-center text-sm text-slate-500">
              Loading wheel...
            </div>
          }

          @if (isAdmin()) {
            <button
              type="button"
              (click)="runRandomDraw()"
              [disabled]="spinning() || eligibleSlots().length === 0 || !canRunDraw()"
              class="w-full max-w-xs min-h-[48px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold shadow-md transition-colors"
            >
              {{ spinning() ? 'Selecting Winner...' : canRunDraw() ? '🎲 Run Fair Random Draw' : '🔒 Locked Until Draw Date' }}
            </button>
          }

          @if (winner(); as w) {
            <div class="mt-4 w-full p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-center">
              <p class="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Winner Selected!</p>
              <p class="text-xl font-bold text-slate-900 dark:text-white mt-1">
                Slot #{{ w.slotNo }} — {{ w.memberName }}
              </p>
            </div>
          }
        </section>

        <!-- Manual Offline Entry + Eligible Pool -->
        <div class="space-y-6">
          <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 class="text-base font-bold text-slate-900 dark:text-white mb-3">Eligible Slots Pool</h2>
            <div class="flex flex-wrap gap-2">
              @for (slot of eligibleSlots(); track slot.slotNo) {
                <span class="px-3 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  #{{ slot.slotNo }} {{ slot.memberName }}
                </span>
              } @empty {
                <p class="text-sm text-slate-500">All slots have already won in this BISI cycle.</p>
              }
            </div>
          </section>

          @if (isAdmin()) {
            <section class="card-surface p-5">
            <div class="flex items-center justify-between gap-2 mb-3">
              <h2 class="text-base font-bold text-slate-900 dark:text-white">Record Manual Offline Draw</h2>
              <span
                class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                [class]="offlineDrawAllowed()
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'"
              >
                {{ offlineDrawAllowed() ? pendingOfflineDraws() + ' Pending' : 'Up to date' }}
              </span>
            </div>

            <!-- BISI Timeline & Draw Progress Summary -->
            <div class="mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-3">
              <div class="grid grid-cols-2 gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <p class="text-slate-500 dark:text-slate-400">BISI Started</p>
                  <p class="font-bold text-slate-900 dark:text-white mt-0.5">{{ bisiStartDate }}</p>
                </div>
                <div>
                  <p class="text-slate-500 dark:text-slate-400">BISI End ({{ totalSlots }} cycles)</p>
                  <p class="font-bold text-slate-900 dark:text-white mt-0.5">{{ bisiEndDate() }}</p>
                </div>
              </div>
              <div class="grid grid-cols-3 gap-2 text-center">
                <div class="p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <p class="text-slate-500 dark:text-slate-400">Expected</p>
                  <p class="text-base font-bold text-slate-900 dark:text-white">{{ expectedDraws() }}</p>
                </div>
                <div class="p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <p class="text-slate-500 dark:text-slate-400">Done</p>
                  <p class="text-base font-bold text-teal-700 dark:text-teal-400">{{ history().length }}</p>
                </div>
                <div class="p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <p class="text-slate-500 dark:text-slate-400">Remaining</p>
                  <p class="text-base font-bold" [class]="pendingOfflineDraws() > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'">
                    {{ pendingOfflineDraws() }}
                  </p>
                </div>
              </div>
            </div>

            <form (ngSubmit)="recordOfflineDraw()" class="space-y-3">
              <select
                [(ngModel)]="manualSlotNo"
                name="manualSlot"
                required
                [disabled]="!offlineDrawAllowed()"
                class="input-field disabled:opacity-50"
              >
                <option [ngValue]="0">Select winning slot...</option>
                @for (slot of eligibleSlots(); track slot.slotNo) {
                  <option [ngValue]="slot.slotNo">Slot #{{ slot.slotNo }} — {{ slot.memberName }}</option>
                }
              </select>
              <button
                type="submit"
                [disabled]="manualSlotNo === 0 || !offlineDrawAllowed()"
                class="w-full min-h-[44px] rounded-xl border border-teal-600 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {{ offlineDrawAllowed() ? 'Save Offline Winner' : '🔒 All Expected Draws Completed' }}
              </button>
            </form>
            </section>
          }
        </div>
      </div>

      <!-- Draw History (Clickable for Payout Details) -->
      <section class="card-surface p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Draw History</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400">Click any draw to view payout (read-only)</span>
        </div>
        <div class="divide-y divide-slate-200 dark:divide-slate-800">
          @for (h of history(); track h.id) {
            <button
              type="button"
              (click)="openPayoutModal(h, true)"
              class="w-full text-left py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors"
            >
              <div>
                <p class="font-semibold text-slate-900 dark:text-white">
                  Cycle #{{ h.cycleNo }} — Slot #{{ h.slotNo }} ({{ h.winnerName }})
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {{ h.date }} • Pot: ₹{{ h.totalPot.toLocaleString('en-IN') }} •
                  Paid: ₹{{ (h.cashAmount + h.upiAmount + h.bankAmount).toLocaleString('en-IN') }}
                </p>
              </div>
              <div class="flex items-center gap-2 self-start sm:self-auto">
                <span
                  class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                  [class]="{
                    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300': h.payoutStatus === 'SETTLED',
                    'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300': h.payoutStatus === 'PARTIAL',
                    'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300': h.payoutStatus === 'PENDING'
                  }"
                >
                  {{ h.payoutStatus }}
                </span>
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {{ h.method }}
                </span>
              </div>
            </button>
          }
        </div>
      </section>

      <!-- Payout Details Popup Modal -->
      @if (activePayout(); as p) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div class="w-full max-w-lg card-surface p-6 shadow-2xl space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h2 class="text-lg font-bold text-slate-900 dark:text-white">
                  Payout Details — {{ p.winnerName }}
                </h2>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  Cycle #{{ p.cycleNo }} • Slot #{{ p.slotNo }} • {{ p.method }} • {{ p.date }}
                </p>
              </div>
              <button
                type="button"
                (click)="activePayout.set(null)"
                class="text-slate-500 hover:text-slate-900 dark:hover:text-white text-sm px-2"
              >
                ✕
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-center">
              <div>
                <p class="text-slate-500 dark:text-slate-400">Total Pot</p>
                <p class="font-bold text-slate-900 dark:text-white text-sm">₹{{ p.totalPot.toLocaleString('en-IN') }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Paid Total</p>
                <p
                  class="font-bold text-sm"
                  [class]="isOverPot(p.totalPot) ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'"
                >
                  ₹{{ draftPaidTotal().toLocaleString('en-IN') }}
                </p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">{{ isOverPot(p.totalPot) ? 'Exceeded By' : 'Remaining' }}</p>
                <p
                  class="font-bold text-sm"
                  [class]="isOverPot(p.totalPot)
                    ? 'text-rose-600 dark:text-rose-400'
                    : p.totalPot - draftPaidTotal() === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'"
                >
                  ₹{{ Math.abs(p.totalPot - draftPaidTotal()).toLocaleString('en-IN') }}
                </p>
              </div>
            </div>

            @if (isOverPot(p.totalPot)) {
              <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                ⚠ Paid Total (₹{{ draftPaidTotal().toLocaleString('en-IN') }}) cannot exceed Total Pot (₹{{ p.totalPot.toLocaleString('en-IN') }}).
              </div>
            }

            <form (ngSubmit)="savePayoutDetails()" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Cash (₹)</label>
                  <input type="number" min="0" [(ngModel)]="draftCash" name="draftCash" [disabled]="payoutReadOnly()" class="input-field disabled:opacity-70" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">UPI (₹)</label>
                  <input type="number" min="0" [(ngModel)]="draftUpi" name="draftUpi" [disabled]="payoutReadOnly()" class="input-field disabled:opacity-70" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Bank Transfer (₹)</label>
                  <input type="number" min="0" [(ngModel)]="draftBank" name="draftBank" [disabled]="payoutReadOnly()" class="input-field disabled:opacity-70" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">UTR / Transaction Reference</label>
                <input type="text" [(ngModel)]="draftUtr" name="draftUtr" [disabled]="payoutReadOnly()" placeholder="e.g. UTR123456789" class="input-field disabled:opacity-70" />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Notes / Reason <span class="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  [(ngModel)]="draftNotes"
                  name="draftNotes"
                  required
                  [disabled]="payoutReadOnly()"
                  placeholder="Required: Paid in person / updated reason..."
                  class="input-field disabled:opacity-70"
                />
              </div>
              <div class="flex gap-2 pt-1">
                <button
                  type="button"
                  (click)="activePayout.set(null)"
                  class="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Close
                </button>
                @if (!payoutReadOnly()) {
                  <button
                    type="submit"
                    [disabled]="isOverPot(p.totalPot) || !draftNotes.trim()"
                    class="flex-1 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
                  >
                    Save Payout Details
                  </button>
                }
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class LuckyDrawComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly wheelColors = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

  protected readonly eligibleSlots = signal<DrawSlot[]>([
    { slotNo: 2, memberName: 'Sneha Patil' },
    { slotNo: 3, memberName: 'Amit Deshmukh' },
    { slotNo: 5, memberName: 'Priya Joshi' },
    { slotNo: 7, memberName: 'Kiran More' },
    { slotNo: 8, memberName: 'Rohan Shinde' },
    { slotNo: 10, memberName: 'Meera Gokhale' },
  ]);

  protected readonly history = signal<DrawHistory[]>([
    {
      id: 'dh-5',
      cycleNo: 5,
      winnerName: 'Vikram Sawant',
      slotNo: 4,
      method: 'IN_APP_RANDOM',
      date: '06 Dec 2026',
      totalPot: 120000,
      cashAmount: 50000,
      upiAmount: 70000,
      bankAmount: 0,
      utrReference: 'UPI9988776655',
      notes: 'Settled on draw day',
      payoutStatus: 'SETTLED',
    },
    {
      id: 'dh-4',
      cycleNo: 4,
      winnerName: 'Rajesh Kulkarni',
      slotNo: 1,
      method: 'MANUAL_OFFLINE',
      date: '06 Nov 2026',
      totalPot: 120000,
      cashAmount: 120000,
      upiAmount: 0,
      bankAmount: 0,
      utrReference: 'CASH-NOV-01',
      notes: 'Paid cash in group meeting',
      payoutStatus: 'SETTLED',
    },
  ]);

  protected readonly Math = Math;
  protected readonly activePayout = signal<DrawHistory | null>(null);
  protected readonly payoutReadOnly = signal(false);
  protected draftCash = 0;
  protected draftUpi = 0;
  protected draftBank = 0;
  protected draftUtr = '';
  protected draftNotes = '';

  protected readonly spinning = signal(false);
  protected readonly wheelRotation = signal(0);
  protected readonly winner = signal<DrawSlot | null>(null);
  protected readonly scheduledDrawDate = signal('2026-12-27');
  protected readonly manualOverride = signal(false);
  protected readonly canRunDraw = computed(() => {
    if (this.manualOverride()) return true;
    const today = new Date().toISOString().slice(0, 10);
    return today >= this.scheduledDrawDate();
  });
  protected readonly bisiStartDate = '06 Aug 2026';
  protected readonly totalSlots = 12;
  protected readonly bisiEndDate = computed(() => {
    const start = new Date('2026-08-06');
    start.setMonth(start.getMonth() + (this.totalSlots - 1));
    return start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  });
  protected readonly expectedDraws = signal(5);
  protected readonly onlineDrawsCount = computed(
    () => this.history().filter((h) => h.method === 'IN_APP_RANDOM').length
  );
  protected readonly offlineDrawsCount = computed(
    () => this.history().filter((h) => h.method === 'MANUAL_OFFLINE').length
  );
  protected readonly remainingOverallDraws = computed(() =>
    Math.max(0, this.totalSlots - this.history().length)
  );
  protected readonly overallProgress = computed(() =>
    Math.round((this.history().length / this.totalSlots) * 100)
  );
  protected readonly pendingOfflineDraws = computed(() =>
    Math.max(0, this.expectedDraws() - this.history().length)
  );
  protected readonly offlineDrawAllowed = computed(() => this.pendingOfflineDraws() > 0);
  protected manualSlotNo = 0;

  protected runRandomDraw(): void {
    const pool = this.eligibleSlots();
    if (pool.length === 0 || this.spinning()) return;

    this.spinning.set(true);
    this.winner.set(null);

    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const selected = pool[arr[0] % pool.length];
    this.wheelRotation.update((r) => r + 1440 + (arr[0] % 360));

    setTimeout(() => {
      this.spinning.set(false);
      this.winner.set(selected);
      this.finalizeWinner(selected, 'IN_APP_RANDOM');
    }, 2800);
  }

  protected draftPaidTotal(): number {
    return (Number(this.draftCash) || 0) + (Number(this.draftUpi) || 0) + (Number(this.draftBank) || 0);
  }

  protected isOverPot(totalPot: number): boolean {
    return this.draftPaidTotal() > totalPot;
  }

  protected openPayoutModal(item: DrawHistory, readOnly = true): void {
    this.payoutReadOnly.set(readOnly);
    this.activePayout.set(item);
    this.draftCash = item.cashAmount;
    this.draftUpi = item.upiAmount;
    this.draftBank = item.bankAmount;
    this.draftUtr = item.utrReference;
    this.draftNotes = item.notes;
  }

  protected savePayoutDetails(): void {
    const current = this.activePayout();
    if (!current || this.isOverPot(current.totalPot) || !this.draftNotes.trim()) return;
    const paidTotal = (this.draftCash || 0) + (this.draftUpi || 0) + (this.draftBank || 0);
    const status: 'PENDING' | 'PARTIAL' | 'SETTLED' =
      paidTotal >= current.totalPot ? 'SETTLED' : paidTotal > 0 ? 'PARTIAL' : 'PENDING';
    this.history.update((list) =>
      list.map((h) =>
        h.id === current.id
          ? {
              ...h,
              cashAmount: this.draftCash || 0,
              upiAmount: this.draftUpi || 0,
              bankAmount: this.draftBank || 0,
              utrReference: this.draftUtr.trim(),
              notes: this.draftNotes.trim(),
              payoutStatus: status,
            }
          : h
      )
    );
    this.activePayout.set(null);
  }

  protected recordOfflineDraw(): void {
    const selected = this.eligibleSlots().find((s) => s.slotNo === this.manualSlotNo);
    if (!selected) return;
    this.winner.set(selected);
    const entry = this.finalizeWinner(selected, 'MANUAL_OFFLINE');
    this.manualSlotNo = 0;
    this.openPayoutModal(entry, false);
  }

  private finalizeWinner(slot: DrawSlot, method: 'IN_APP_RANDOM' | 'MANUAL_OFFLINE'): DrawHistory {
    const entry: DrawHistory = {
      id: `dh-${Date.now()}`,
      cycleNo: 6,
      winnerName: slot.memberName,
      slotNo: slot.slotNo,
      method,
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      totalPot: 120000,
      cashAmount: 0,
      upiAmount: 0,
      bankAmount: 0,
      utrReference: '',
      notes: '',
      payoutStatus: 'PENDING',
    };
    this.eligibleSlots.update((list) => list.filter((s) => s.slotNo !== slot.slotNo));
    this.history.update((list) => [entry, ...list]);
    return entry;
  }
}
