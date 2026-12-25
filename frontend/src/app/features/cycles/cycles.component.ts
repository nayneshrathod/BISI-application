import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';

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

@Component({
  selector: 'app-cycles',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Cycles &amp; Due Calendar</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Track monthly collection progress, due dates, and trigger quick payments.
          </p>
        </div>
        @if (isAdmin()) {
          <a
            routerLink="/payments"
            class="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            + Quick Payment
          </a>
        }
      </div>

      <!-- Current Cycle Spotlight -->
      @if (currentCycle(); as cycle) {
        <section class="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-2xl p-6 text-white shadow-lg">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <span class="text-xs font-semibold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                Current Open Cycle
              </span>
              <h2 class="text-2xl font-bold mt-2">{{ cycle.groupName }} — Cycle #{{ cycle.cycleNumber }}</h2>
              <p class="text-sm text-indigo-100">Due Date: {{ cycle.dueDate }}</p>
            </div>
            <div class="text-left sm:text-right">
              <p class="text-xs text-indigo-200">Collection Progress</p>
              <p class="text-3xl font-bold">{{ progressPercent() }}%</p>
            </div>
          </div>

          <div class="w-full h-3 bg-white/20 rounded-full overflow-hidden mb-3">
            <div class="h-full bg-emerald-400 rounded-full transition-all" [style.width.%]="progressPercent()"></div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-indigo-100">
            <span>Collected: {{ cycle.collected | currency:'INR':'symbol':'1.0-0' }} / {{ cycle.target | currency:'INR':'symbol':'1.0-0' }}</span>
            <span>{{ cycle.paidSlots }} of {{ cycle.totalSlots }} slots paid</span>
          </div>
        </section>
      }

      <!-- Due Calendar List -->
      <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">Cycle Calendar</h2>
        <div class="space-y-3">
          @for (item of cycles(); track item.id) {
            <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <p class="font-semibold text-slate-900 dark:text-white">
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
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Due: {{ item.dueDate }} • {{ item.paidSlots }}/{{ item.totalSlots }} paid
                </p>
              </div>
              <div class="flex items-center gap-3">
                <p class="text-sm font-bold text-slate-900 dark:text-white">
                  {{ item.collected | currency:'INR':'symbol':'1.0-0' }} / {{ item.target | currency:'INR':'symbol':'1.0-0' }}
                </p>
                @if (item.status === 'OPEN') {
                  <a
                    routerLink="/payments"
                    class="min-h-[40px] inline-flex items-center px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Pay
                  </a>
                }
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class CyclesComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly cycles = signal<CycleRow[]>([
    {
      id: 'cyc-6',
      cycleNumber: 6,
      groupName: 'Diwali Gold BISI 2026',
      dueDate: '05 Jan 2027',
      collected: 100000,
      target: 120000,
      paidSlots: 10,
      totalSlots: 12,
      status: 'OPEN',
    },
    {
      id: 'cyc-7',
      cycleNumber: 7,
      groupName: 'Diwali Gold BISI 2026',
      dueDate: '05 Feb 2027',
      collected: 0,
      target: 120000,
      paidSlots: 0,
      totalSlots: 12,
      status: 'UPCOMING',
    },
    {
      id: 'cyc-5',
      cycleNumber: 5,
      groupName: 'Diwali Gold BISI 2026',
      dueDate: '05 Dec 2026',
      collected: 120000,
      target: 120000,
      paidSlots: 12,
      totalSlots: 12,
      status: 'CLOSED',
    },
  ]);

  protected readonly currentCycle = computed(() =>
    this.cycles().find((c) => c.status === 'OPEN') ?? this.cycles()[0]
  );

  protected readonly progressPercent = computed(() => {
    const c = this.currentCycle();
    return c && c.target > 0 ? Math.round((c.collected / c.target) * 100) : 0;
  });
}
