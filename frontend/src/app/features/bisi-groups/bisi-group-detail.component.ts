import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';

type DetailTab = 'OVERVIEW' | 'CYCLES' | 'MEMBERS' | 'DRAWS' | 'PAYOUTS';

@Component({
  selector: 'app-bisi-group-detail',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <a routerLink="/bisi-groups" class="text-sm text-indigo-600 dark:text-indigo-400 hover:underline">
            ← Back to BISI Groups
          </a>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white mt-1">Diwali Gold BISI 2026</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Group ID: {{ groupId() }} • ₹10,000/month • 12 Slots • Pool ₹1,20,000
          </p>
        </div>
        <a
          routerLink="/lucky-draw"
          class="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
        >
          Run Lucky Draw
        </a>
      </div>

      <!-- Tabs -->
      <div class="flex overflow-x-auto gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        @for (tab of tabs; track tab.key) {
          <button
            type="button"
            (click)="activeTab.set(tab.key)"
            class="min-h-[44px] px-4 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors"
            [class]="activeTab() === tab.key
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'"
          >
            {{ tab.label }}
          </button>
        }
      </div>

      <!-- Tab Content -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        @switch (activeTab()) {
          @case ('OVERVIEW') {
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p class="text-xs text-slate-500 dark:text-slate-400">Total Collected (All Cycles)</p>
                <p class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{{ 700000 | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p class="text-xs text-slate-500 dark:text-slate-400">Total Paid Out</p>
                <p class="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{{ 600000 | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p class="text-xs text-slate-500 dark:text-slate-400">Eligible Draw Slots Left</p>
                <p class="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">7 / 12</p>
              </div>
            </div>
          }
          @case ('CYCLES') {
            <div class="space-y-3">
              @for (cycle of cycles; track cycle.no) {
                <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">Cycle #{{ cycle.no }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">Due: {{ cycle.dueDate }}</p>
                  </div>
                  <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    {{ cycle.status }} ({{ cycle.paid }}/12)
                  </span>
                </div>
              }
            </div>
          }
          @case ('MEMBERS') {
            <div class="divide-y divide-slate-200 dark:divide-slate-800">
              @for (slot of slots; track slot.no) {
                <div class="py-3 flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">Slot #{{ slot.no }} — {{ slot.member }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">{{ slot.phone }}</p>
                  </div>
                  <span
                    class="text-xs font-semibold px-2.5 py-1 rounded-full"
                    [class]="slot.won
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'"
                  >
                    {{ slot.won ? 'Won Draw' : 'Eligible' }}
                  </span>
                </div>
              }
            </div>
          }
          @case ('DRAWS') {
            <div class="space-y-3">
              @for (draw of draws; track draw.cycle) {
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">Cycle #{{ draw.cycle }} Winner: {{ draw.winner }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">Method: {{ draw.method }} • {{ draw.date }}</p>
                  </div>
                  <span class="text-sm font-bold text-indigo-600 dark:text-indigo-400">{{ 120000 | currency:'INR':'symbol':'1.0-0' }}</span>
                </div>
              }
            </div>
          }
          @case ('PAYOUTS') {
            <div class="space-y-3">
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <p class="font-semibold text-slate-900 dark:text-white">Vikram Sawant (Slot #4)</p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">UPI ₹70,000 + Bank Transfer ₹50,000 • UTR: HDFCR20261220</p>
                </div>
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                  SETTLED
                </span>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class BisiGroupDetailComponent {
  private readonly route = inject(ActivatedRoute);
  protected readonly groupId = signal(this.route.snapshot.paramMap.get('id') ?? 'grp-1');
  protected readonly activeTab = signal<DetailTab>('OVERVIEW');

  protected readonly tabs: { key: DetailTab; label: string }[] = [
    { key: 'OVERVIEW', label: 'Overview' },
    { key: 'CYCLES', label: 'Cycles' },
    { key: 'MEMBERS', label: 'Members / Slots' },
    { key: 'DRAWS', label: 'Draws' },
    { key: 'PAYOUTS', label: 'Payouts' },
  ];

  protected readonly cycles = [
    { no: 6, dueDate: '05 Jan 2027', status: 'OPEN', paid: 10 },
    { no: 5, dueDate: '05 Dec 2026', status: 'CLOSED', paid: 12 },
    { no: 4, dueDate: '05 Nov 2026', status: 'CLOSED', paid: 12 },
  ];

  protected readonly slots = [
    { no: 1, member: 'Rajesh Kulkarni', phone: '+91 98765 43210', won: true },
    { no: 2, member: 'Sneha Patil', phone: '+91 98765 43211', won: false },
    { no: 3, member: 'Amit Deshmukh', phone: '+91 98765 43212', won: false },
    { no: 4, member: 'Vikram Sawant', phone: '+91 98765 43213', won: true },
  ];

  protected readonly draws = [
    { cycle: 5, winner: 'Vikram Sawant (Slot #4)', method: 'IN_APP_RANDOM', date: '06 Dec 2026' },
    { cycle: 4, winner: 'Rajesh Kulkarni (Slot #1)', method: 'MANUAL_OFFLINE', date: '06 Nov 2026' },
  ];
}
