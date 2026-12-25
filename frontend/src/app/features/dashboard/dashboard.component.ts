import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';

interface KpiCard {
  label: string;
  value: string;
  subtext: string;
  tone: 'indigo' | 'emerald' | 'amber' | 'rose';
}

interface ActiveGroupSummary {
  id: string;
  name: string;
  cycle: number;
  totalCycles: number;
  collected: number;
  target: number;
  nextDueDate: string;
  paidCount: number;
  totalSlots: number;
}

interface MemberSlotItem {
  id: string;
  groupId: string;
  groupName: string;
  slotLabel: string;
  installment: number;
  nextDueDate: string;
  paidCycles: number;
  totalCycles: number;
  drawStatus: 'ELIGIBLE' | 'WON';
}

interface UpcomingDue {
  id: string;
  memberName: string;
  groupName: string;
  amount: number;
  dueDate: string;
  status: 'PENDING' | 'OVERDUE' | 'PARTIAL';
}

interface ActivityItem {
  id: string;
  message: string;
  time: string;
  type: 'PAYMENT' | 'DRAW' | 'PAYOUT' | 'REMINDER';
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto animate-fade-in">
      <!-- Header (role-locked to logged-in user, no role switcher) -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-semibold mb-2"
               [class]="isAdmin()
                 ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300'
                 : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300'">
            <span class="w-1.5 h-1.5 rounded-full" [class]="isAdmin() ? 'bg-teal-600 dark:bg-teal-400' : 'bg-indigo-600 dark:bg-indigo-400'"></span>
            {{ isAdmin() ? 'Admin / Organizer Portal' : 'Member Transparency Portal' }}
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            @if (isAdmin()) {
              Organizer Dashboard
            } @else {
              My BISI Overview
            }
          </h1>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            @if (isAdmin()) {
              Manage collections, lucky draws, payouts, and member reminders across all active BISIs.
            } @else {
              Track your personal slots, upcoming installments, draw eligibility, and transparent group ledger.
            }
          </p>
        </div>

        @if (isAdmin()) {
          <div class="flex flex-wrap items-center gap-2">
            <a
              routerLink="/lucky-draw"
              class="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-all"
            >
              Run Draw
            </a>
            <a
              routerLink="/payments"
              class="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-all shadow-sm"
            >
              + Record Payment
            </a>
          </div>
        }
      </div>

      <!-- Skeleton Loading Animation -->
      @if (isLoading()) {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Loading summary">
          @for (n of [1, 2, 3, 4]; track n) {
            <div class="card-surface p-5 space-y-3">
              <div class="skeleton-shimmer h-3.5 w-28"></div>
              <div class="skeleton-shimmer h-8 w-36"></div>
              <div class="skeleton-shimmer h-3 w-40"></div>
            </div>
          }
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="lg:col-span-2 card-surface p-5 space-y-4">
            <div class="skeleton-shimmer h-5 w-44"></div>
            <div class="skeleton-shimmer h-24 w-full rounded-xl"></div>
            <div class="skeleton-shimmer h-24 w-full rounded-xl"></div>
          </div>
          <div class="card-surface p-5 space-y-3">
            <div class="skeleton-shimmer h-5 w-36"></div>
            <div class="skeleton-shimmer h-16 w-full rounded-xl"></div>
            <div class="skeleton-shimmer h-16 w-full rounded-xl"></div>
            <div class="skeleton-shimmer h-16 w-full rounded-xl"></div>
          </div>
        </div>
      } @else {
        <!-- KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          @for (card of kpiCards(); track card.label) {
            <div class="card-surface p-5 hover:shadow-md transition-all">
              <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {{ card.label }}
              </p>
              <p
                class="text-2xl sm:text-3xl font-bold mt-2 tracking-tight"
                [class]="{
                  'text-teal-700 dark:text-teal-400': card.tone === 'indigo',
                  'text-emerald-600 dark:text-emerald-400': card.tone === 'emerald',
                  'text-amber-600 dark:text-amber-400': card.tone === 'amber',
                  'text-rose-600 dark:text-rose-400': card.tone === 'rose'
                }"
              >
                {{ card.value }}
              </p>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{{ card.subtext }}</p>
            </div>
          }
        </div>

        <!-- Admin Quick Actions Bar -->
        @if (isAdmin()) {
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <a routerLink="/payments" class="card-surface p-3.5 flex items-center gap-3 hover:border-teal-500 transition-colors">
              <span class="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center text-lg font-bold">₹</span>
              <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">Record Payment</span>
            </a>
            <a routerLink="/lucky-draw" class="card-surface p-3.5 flex items-center gap-3 hover:border-indigo-500 transition-colors">
              <span class="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-lg">🎲</span>
              <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">Lucky Draw</span>
            </a>
            <a routerLink="/payouts" class="card-surface p-3.5 flex items-center gap-3 hover:border-amber-500 transition-colors">
              <span class="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center text-lg">🏦</span>
              <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">Record Payout</span>
            </a>
            <a routerLink="/notifications" class="card-surface p-3.5 flex items-center gap-3 hover:border-emerald-500 transition-colors">
              <span class="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-lg">💬</span>
              <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">Send Reminder</span>
            </a>
          </div>
        }

        <!-- Main Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Left column: Admin sees all Active Groups; Member sees My Slots first -->
          <section class="lg:col-span-2 card-surface p-5">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-base font-bold text-slate-900 dark:text-white">
                {{ isAdmin() ? 'Active BISI Groups' : 'My Enrolled Slots & Groups' }}
              </h2>
              <a routerLink="/bisi-groups" class="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                View all
              </a>
            </div>

            @if (!isAdmin()) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                @for (slot of memberSlots(); track slot.id) {
                  <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                    <div class="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <p class="font-semibold text-slate-900 dark:text-white text-sm">{{ slot.groupName }}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">{{ slot.slotLabel }}</p>
                      </div>
                      <span
                        class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                        [class]="slot.drawStatus === 'WON'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                          : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'"
                      >
                        {{ slot.drawStatus }}
                      </span>
                    </div>
                    <div class="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mt-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <span>{{ slot.installment | currency:'INR':'symbol':'1.0-0' }}/cycle</span>
                      <span>{{ slot.paidCycles }}/{{ slot.totalCycles }} paid • Due {{ slot.nextDueDate }}</span>
                    </div>
                  </div>
                }
              </div>
            }

            <div class="space-y-4">
              @for (group of activeGroups(); track group.id) {
                <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <div>
                      <a
                        [routerLink]="['/bisi-groups', group.id]"
                        class="font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                      >
                        {{ group.name }}
                      </a>
                      <p class="text-xs text-slate-500 dark:text-slate-400">
                        Cycle {{ group.cycle }} / {{ group.totalCycles }} • Next due: {{ group.nextDueDate }}
                      </p>
                    </div>
                    <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 self-start sm:self-auto">
                      {{ group.paidCount }}/{{ group.totalSlots }} Paid
                    </span>
                  </div>

                  <div class="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      class="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-500"
                      [style.width.%]="(group.collected / group.target) * 100"
                    ></div>
                  </div>
                  <div class="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                    <span>Collected: {{ group.collected | currency:'INR':'symbol':'1.0-0' }}</span>
                    <span>Target: {{ group.target | currency:'INR':'symbol':'1.0-0' }}</span>
                  </div>
                </div>
              } @empty {
                <p class="text-sm text-slate-500 py-6 text-center">No active BISI groups found.</p>
              }
            </div>
          </section>

          <!-- Upcoming Dues -->
          <section class="card-surface p-5">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-base font-bold text-slate-900 dark:text-white">
                {{ isAdmin() ? 'Pending & Overdue Dues' : 'My Upcoming Dues' }}
              </h2>
              <a routerLink="/cycles" class="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                Calendar
              </a>
            </div>
            <div class="space-y-3">
              @for (due of visibleDues(); track due.id) {
                <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">{{ due.memberName }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400 truncate">{{ due.groupName }} • {{ due.dueDate }}</p>
                  </div>
                  <div class="text-right shrink-0 ml-2">
                    <p class="text-sm font-bold text-slate-900 dark:text-white">{{ due.amount | currency:'INR':'symbol':'1.0-0' }}</p>
                    <span
                      class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      [class]="{
                        'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300': due.status === 'OVERDUE',
                        'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300': due.status === 'PARTIAL',
                        'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300': due.status === 'PENDING'
                      }"
                    >
                      {{ due.status }}
                    </span>
                  </div>
                </div>
              }
            </div>
          </section>
        </div>

        <!-- Recent Activity -->
        <section class="card-surface p-5">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              {{ isAdmin() ? 'Recent Activity' : 'Transparent Group Activity' }}
            </h2>
            @if (isAdmin()) {
              <a routerLink="/reports" class="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                Audit Log
              </a>
            }
          </div>
          <div class="divide-y divide-slate-200 dark:divide-slate-800">
            @for (item of recentActivity(); track item.id) {
              <div class="py-3 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    [class]="{
                      'bg-emerald-500': item.type === 'PAYMENT',
                      'bg-indigo-500': item.type === 'DRAW',
                      'bg-amber-500': item.type === 'PAYOUT',
                      'bg-sky-500': item.type === 'REMINDER'
                    }"
                  ></span>
                  <p class="text-sm text-slate-700 dark:text-slate-200 truncate">{{ item.message }}</p>
                </div>
                <span class="text-xs text-slate-500 dark:text-slate-400 shrink-0">{{ item.time }}</span>
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  private readonly authStore = inject(AuthStore);

  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly isLoading = signal(true);

  ngOnInit(): void {
    setTimeout(() => this.isLoading.set(false), 350);
  }

  protected readonly kpiCards = computed<KpiCard[]>(() =>
    this.isAdmin()
      ? [
          { label: 'Active BISI Groups', value: '3', subtext: '37 total active slots', tone: 'indigo' },
          { label: 'Collected This Month', value: '₹3,85,000', subtext: '86% of ₹4,50,000 target', tone: 'emerald' },
          { label: 'Pending Dues', value: '₹65,000', subtext: '7 slots awaiting payment', tone: 'amber' },
          { label: 'Overdue Alerts', value: '2', subtext: 'Grace period exceeded', tone: 'rose' },
        ]
      : [
          { label: 'My Active Slots', value: '2', subtext: 'Across 2 BISI groups', tone: 'indigo' },
          { label: 'Total Paid So Far', value: '₹1,20,000', subtext: '100% on-time record', tone: 'emerald' },
          { label: 'Next Installment', value: '₹10,000', subtext: 'Due on 05 Jan 2027', tone: 'amber' },
          { label: 'Draw Status', value: 'Eligible', subtext: 'Slot #7 in Diwali Gold BISI', tone: 'emerald' },
        ]
  );

  protected readonly memberSlots = signal<MemberSlotItem[]>([
    {
      id: 'ms-1',
      groupId: 'grp-1',
      groupName: 'Diwali Gold BISI 2026',
      slotLabel: 'Slot #7 • Monthly',
      installment: 10000,
      nextDueDate: '05 Jan 2027',
      paidCycles: 6,
      totalCycles: 12,
      drawStatus: 'ELIGIBLE',
    },
    {
      id: 'ms-2',
      groupId: 'grp-2',
      groupName: 'Family Savings Circle',
      slotLabel: 'Slot #3 • Monthly',
      installment: 20000,
      nextDueDate: '10 Jan 2027',
      paidCycles: 3,
      totalCycles: 10,
      drawStatus: 'ELIGIBLE',
    },
  ]);

  protected readonly activeGroups = signal<ActiveGroupSummary[]>([
    {
      id: 'grp-1',
      name: 'Diwali Gold BISI 2026',
      cycle: 6,
      totalCycles: 12,
      collected: 100000,
      target: 120000,
      nextDueDate: '05 Jan 2027',
      paidCount: 10,
      totalSlots: 12,
    },
    {
      id: 'grp-2',
      name: 'Family Savings Circle',
      cycle: 3,
      totalCycles: 10,
      collected: 180000,
      target: 200000,
      nextDueDate: '10 Jan 2027',
      paidCount: 9,
      totalSlots: 10,
    },
    {
      id: 'grp-3',
      name: 'Pune Tech Friends BISI',
      cycle: 9,
      totalCycles: 15,
      collected: 105000,
      target: 130000,
      nextDueDate: '12 Jan 2027',
      paidCount: 11,
      totalSlots: 15,
    },
  ]);

  protected readonly allDues = signal<UpcomingDue[]>([
    { id: 'd-1', memberName: 'Amit Deshmukh', groupName: 'Diwali Gold BISI', amount: 10000, dueDate: '05 Jan', status: 'PENDING' },
    { id: 'd-2', memberName: 'Priya Joshi', groupName: 'Family Savings Circle', amount: 20000, dueDate: '10 Jan', status: 'PARTIAL' },
    { id: 'd-3', memberName: 'Rohan Shinde', groupName: 'Pune Tech Friends', amount: 10000, dueDate: '28 Dec', status: 'OVERDUE' },
  ]);

  protected readonly visibleDues = computed<UpcomingDue[]>(() =>
    this.isAdmin()
      ? this.allDues()
      : [
          { id: 'md-1', memberName: 'Nano Member (Slot #7)', groupName: 'Diwali Gold BISI', amount: 10000, dueDate: '05 Jan', status: 'PENDING' },
          { id: 'md-2', memberName: 'Nano Member (Slot #3)', groupName: 'Family Savings Circle', amount: 20000, dueDate: '10 Jan', status: 'PENDING' },
        ]
  );

  protected readonly recentActivity = signal<ActivityItem[]>([
    { id: 'a-1', message: 'Sneha Patil paid ₹10,000 via UPI for Cycle #6 | Collected: 10/12', time: '12m ago', type: 'PAYMENT' },
    { id: 'a-2', message: 'Lucky Draw #5 completed: Slot #4 (Vikram Sawant) won ₹1,20,000', time: '2d ago', type: 'DRAW' },
    { id: 'a-3', message: 'Split payout settled: ₹70,000 UPI + ₹50,000 Bank Transfer', time: '2d ago', type: 'PAYOUT' },
    { id: 'a-4', message: '4-day pre-due WhatsApp reminders queued for 12 members', time: '3d ago', type: 'REMINDER' },
  ]);
}
