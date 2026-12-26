import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

interface CycleRow {
  id: string;
  cycleNumber: number;
  groupName: string;
  dueDate: string;
  collected: number;
  target: number;
  paidSlots: number;
  totalSlots: number;
  status: 'OPEN' | 'UPCOMING' | 'CLOSED';
}

interface CyclePayment {
  id: string;
  memberName: string;
  slotNo: number;
  amount: number;
  mode: string;
  status: string;
  reference: string;
  paidAt: string;
}

@Component({
  selector: 'app-cycles',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-[var(--text-primary)]">Cycles &amp; Due Calendar</h1>
          <p class="text-sm text-[var(--text-secondary)]">
            Track monthly collection progress, due dates, and click any cycle to see who paid.
          </p>
        </div>
        @if (isAdmin()) {
          <a routerLink="/payments" class="btn-primary">+ Quick Payment</a>
        }
      </div>

      <!-- Current Cycle Spotlight (Clickable) -->
      @if (currentCycle(); as cycle) {
        <section
          (click)="openCycleModal(cycle)"
          class="bg-gradient-to-br from-[var(--accent)] to-[var(--accent-secondary)] rounded-2xl p-6 text-white shadow-lg cursor-pointer hover:brightness-105 transition-all"
        >
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <span class="text-xs font-semibold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                Current Open Cycle · Click for details
              </span>
              <h2 class="text-2xl font-bold mt-2">{{ cycle.groupName }} — Cycle #{{ cycle.cycleNumber }}</h2>
              <p class="text-sm text-white/85">Due Date: {{ cycle.dueDate }}</p>
            </div>
            <div class="text-left sm:text-right">
              <p class="text-xs text-white/80">Collection Progress</p>
              <p class="text-3xl font-bold font-mono">{{ progressPercent() }}%</p>
            </div>
          </div>

          <div class="w-full h-3 bg-white/20 rounded-full overflow-hidden mb-3">
            <div class="h-full bg-white rounded-full transition-all" [style.width.%]="progressPercent()"></div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-white/90">
            <span>Collected: <strong class="font-mono">{{ cycle.collected | currency:'INR':'symbol':'1.0-0' }}</strong> / <strong class="font-mono">{{ cycle.target | currency:'INR':'symbol':'1.0-0' }}</strong></span>
            <span>{{ cycle.paidSlots }} of {{ cycle.totalSlots }} slots paid</span>
          </div>
        </section>
      }

      <!-- Due Calendar List -->
      <section class="card-surface p-5">
        <h2 class="text-base font-bold text-[var(--text-primary)] mb-4">Cycle Calendar</h2>
        <div class="space-y-3">
          @for (item of cycles(); track item.id) {
            <div
              (click)="openCycleModal(item)"
              class="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)] hover:border-[var(--accent)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer transition-colors"
            >
              <div>
                <div class="flex items-center gap-2">
                  <p class="font-semibold text-[var(--text-primary)]">
                    {{ item.groupName }} • Cycle #{{ item.cycleNumber }}
                  </p>
                  <span
                    class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    [class]="{
                      'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300': item.status === 'OPEN',
                      'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300': item.status === 'UPCOMING',
                      'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300': item.status === 'CLOSED'
                    }"
                  >
                    {{ item.status }}
                  </span>
                </div>
                <p class="text-xs text-[var(--text-muted)] mt-0.5">
                  Due: {{ item.dueDate }} • {{ item.paidSlots }}/{{ item.totalSlots }} paid
                </p>
              </div>
              <div class="flex items-center gap-3">
                <p class="text-sm font-bold font-mono text-[var(--text-primary)]">
                  {{ item.collected | currency:'INR':'symbol':'1.0-0' }} / {{ item.target | currency:'INR':'symbol':'1.0-0' }}
                </p>
                @if (item.status === 'OPEN') {
                  <a
                    routerLink="/payments"
                    (click)="$event.stopPropagation()"
                    class="min-h-[38px] inline-flex items-center px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold"
                  >
                    Pay
                  </a>
                }
              </div>
            </div>
          } @empty {
            <p class="text-sm text-[var(--text-muted)] py-6 text-center">No cycles found.</p>
          }
        </div>
      </section>

      <!-- Cycle Payments Detail Popup -->
      @if (selectedCycle(); as sc) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4" (click)="selectedCycle.set(null)">
          <div class="card-surface w-full max-w-2xl p-6 space-y-4 max-h-[85vh] flex flex-col" (click)="$event.stopPropagation()">
            <div class="flex items-start justify-between">
              <div>
                <h2 class="text-lg font-bold text-[var(--text-primary)]">{{ sc.groupName }} — Cycle #{{ sc.cycleNumber }}</h2>
                <p class="text-xs text-[var(--text-muted)]">Due Date: {{ sc.dueDate }} • {{ sc.paidSlots }}/{{ sc.totalSlots }} slots paid</p>
              </div>
              <button type="button" (click)="selectedCycle.set(null)" class="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xl leading-none px-2 cursor-pointer">×</button>
            </div>

            <div class="grid grid-cols-3 gap-3 text-xs">
              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-[var(--text-muted)]">Target</p>
                <p class="text-base font-bold font-mono text-[var(--text-primary)] mt-0.5">{{ sc.target | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-[var(--text-muted)]">Collected</p>
                <p class="text-base font-bold font-mono text-[var(--success)] mt-0.5">{{ sc.collected | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-3 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-color)]">
                <p class="text-[var(--text-muted)]">Pending</p>
                <p class="text-base font-bold font-mono text-[var(--warning)] mt-0.5">{{ (sc.target - sc.collected > 0 ? sc.target - sc.collected : 0) | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
            </div>

            <div class="flex-1 overflow-y-auto border border-[var(--border-color)] rounded-xl">
              @if (loadingPayments()) {
                <p class="p-6 text-center text-sm text-[var(--text-muted)]">Loading payments...</p>
              } @else {
                <table class="w-full text-left text-sm">
                  <thead class="bg-[var(--bg-muted)] text-[11px] uppercase text-[var(--text-muted)] sticky top-0">
                    <tr>
                      <th class="px-3 py-2.5">Member</th>
                      <th class="px-3 py-2.5 text-right">Amount</th>
                      <th class="px-3 py-2.5">Mode</th>
                      <th class="px-3 py-2.5">Status</th>
                      <th class="px-3 py-2.5">Paid Date</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--border-color)]">
                    @for (p of cyclePayments(); track p.id) {
                      <tr>
                        <td class="px-3 py-2.5">
                          <span class="font-medium text-[var(--text-primary)]">{{ p.memberName }}</span>
                          <span class="block text-xs text-[var(--text-muted)]">Slot #{{ p.slotNo }}@if (p.reference && p.reference !== '—') { · {{ p.reference }} }</span>
                        </td>
                        <td class="px-3 py-2.5 text-right font-mono font-semibold text-[var(--success)]">{{ p.amount | currency:'INR':'symbol':'1.0-0' }}</td>
                        <td class="px-3 py-2.5 text-xs text-[var(--text-secondary)]">{{ p.mode || '—' }}</td>
                        <td class="px-3 py-2.5">
                          <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">{{ p.status }}</span>
                        </td>
                        <td class="px-3 py-2.5 text-xs text-[var(--text-muted)]">{{ p.paidAt || '—' }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="px-3 py-8 text-center text-sm text-[var(--text-muted)]">No payments recorded for this cycle yet.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              }
            </div>

            <div class="flex justify-end gap-2">
              @if (isAdmin() && sc.status === 'OPEN') {
                <a routerLink="/payments" class="btn-primary">Record Payment</a>
              }
              <button type="button" (click)="selectedCycle.set(null)" class="btn-secondary">Close</button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CyclesComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly cycles = signal<CycleRow[]>([]);
  protected readonly selectedCycle = signal<CycleRow | null>(null);
  protected readonly cyclePayments = signal<CyclePayment[]>([]);
  protected readonly loadingPayments = signal(false);

  ngOnInit(): void {
    this.api.get<CycleRow[]>('/cycles').subscribe({
      next: (data) => this.cycles.set(Array.isArray(data) ? data : []),
      error: () => this.cycles.set([]),
    });
  }

  protected openCycleModal(cycle: CycleRow): void {
    this.selectedCycle.set(cycle);
    this.loadingPayments.set(true);
    this.cyclePayments.set([]);
    this.api.get<CyclePayment[]>('/payments', { cycle_id: cycle.id }).subscribe({
      next: (rows) => {
        this.cyclePayments.set(Array.isArray(rows) ? rows : []);
        this.loadingPayments.set(false);
      },
      error: () => {
        this.cyclePayments.set([]);
        this.loadingPayments.set(false);
      },
    });
  }

  protected readonly currentCycle = computed(() =>
    this.cycles().find((c) => c.status === 'OPEN') ?? this.cycles()[0]
  );

  protected readonly progressPercent = computed(() => {
    const c = this.currentCycle();
    return c && c.target > 0 ? Math.min(100, Math.round((c.collected / c.target) * 100)) : 0;
  });
}
