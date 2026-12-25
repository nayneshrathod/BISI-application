import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';
import { AutoAnimateDirective } from '../../shared/directives/auto-animate.directive';

interface DashboardResponse {
  kpis?: KpiCard[];
  memberSlots?: MemberSlotItem[];
  activeGroups?: ActiveGroupSummary[];
  upcomingDues?: UpcomingDue[];
  recentActivity?: ActivityItem[];
}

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
  imports: [CurrencyPipe, RouterLink, AutoAnimateDirective],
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
            <span class="w-1.5 h-1.5 rounded-full" [class]="isAdmin() ? 'bg-[#059669] dark:bg-teal-400' : 'bg-[#047857] dark:bg-indigo-400'"></span>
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
              class="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-all shadow-sm"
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
                  'text-[#047857] dark:text-[#059669]': card.tone === 'indigo',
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
              <span class="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-[#047857] dark:text-teal-300 flex items-center justify-center text-lg font-bold">₹</span>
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
              <a routerLink="/bisi-groups" class="text-sm font-semibold text-[#047857] dark:text-[#059669] hover:underline">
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

            <div [appAutoAnimate] class="space-y-4 max-h-[420px] overflow-y-auto pr-1">
              @for (group of activeGroups(); track group.id) {
                <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <div>
                      <a
                        [routerLink]="['/bisi-groups', group.id]"
                        class="font-semibold text-slate-900 dark:text-white hover:text-[#059669] dark:hover:text-[#059669] transition-colors"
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
              <a routerLink="/cycles" class="text-sm font-semibold text-[#047857] dark:text-[#059669] hover:underline">
                Calendar
              </a>
            </div>
            <div [appAutoAnimate] class="space-y-3 max-h-[420px] overflow-y-auto pr-1">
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
              <a routerLink="/reports" class="text-sm font-semibold text-[#047857] dark:text-[#059669] hover:underline">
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
  private readonly api = inject(ApiService);

  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly isLoading = signal(true);

  protected readonly kpiCards = signal<KpiCard[]>([]);
  protected readonly memberSlots = signal<MemberSlotItem[]>([]);
  protected readonly activeGroups = signal<ActiveGroupSummary[]>([]);
  protected readonly allDues = signal<UpcomingDue[]>([]);
  protected readonly recentActivity = signal<ActivityItem[]>([]);

  protected readonly visibleDues = computed<UpcomingDue[]>(() => this.allDues());

  ngOnInit(): void {
    this.api.get<DashboardResponse>('/dashboard').subscribe({
      next: (data) => {
        this.kpiCards.set(Array.isArray(data?.kpis) ? data.kpis : []);
        this.memberSlots.set(Array.isArray(data?.memberSlots) ? data.memberSlots : []);
        this.activeGroups.set(Array.isArray(data?.activeGroups) ? data.activeGroups : []);
        this.allDues.set(Array.isArray(data?.upcomingDues) ? data.upcomingDues : []);
        this.recentActivity.set(Array.isArray(data?.recentActivity) ? data.recentActivity : []);
        this.isLoading.set(false);
      },
      error: () => {
        this.kpiCards.set([]);
        this.memberSlots.set([]);
        this.activeGroups.set([]);
        this.allDues.set([]);
        this.recentActivity.set([]);
        this.isLoading.set(false);
      },
    });
  }
}
