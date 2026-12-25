import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type DetailTab = 'OVERVIEW' | 'CYCLES' | 'MEMBERS' | 'DRAWS' | 'PAYOUTS';

interface GroupCycle {
  no: number;
  dueDate: string;
  status: string;
  paid: number;
  totalSlots?: number;
}

interface GroupSlot {
  no: number;
  member: string;
  phone: string;
  won: boolean;
}

interface GroupDraw {
  cycle: number;
  winner: string;
  method: string;
  date: string;
  amount: number;
}

interface GroupPayout {
  id: string;
  member: string;
  details: string;
  status: string;
}

interface GroupDetailResponse {
  id?: string;
  name?: string;
  installmentAmount?: number;
  totalSlots?: number;
  poolAmount?: number;
  totalCollected?: number;
  totalPaidOut?: number;
  eligibleSlotsLeft?: number;
  cycles?: GroupCycle[];
  slots?: GroupSlot[];
  draws?: GroupDraw[];
  payouts?: GroupPayout[];
}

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
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white mt-1">{{ groupName() }}</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Group ID: {{ groupId() }} • {{ installmentAmount() | currency:'INR':'symbol':'1.0-0' }}/month • {{ totalSlots() }} Slots • Pool {{ poolAmount() | currency:'INR':'symbol':'1.0-0' }}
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
                <p class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{{ totalCollected() | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p class="text-xs text-slate-500 dark:text-slate-400">Total Paid Out</p>
                <p class="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{{ totalPaidOut() | currency:'INR':'symbol':'1.0-0' }}</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p class="text-xs text-slate-500 dark:text-slate-400">Eligible Draw Slots Left</p>
                <p class="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{{ eligibleSlotsLeft() }} / {{ totalSlots() }}</p>
              </div>
            </div>
          }
          @case ('CYCLES') {
            <div class="space-y-3">
              @for (cycle of cycles(); track cycle.no) {
                <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">Cycle #{{ cycle.no }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">Due: {{ cycle.dueDate }}</p>
                  </div>
                  <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    {{ cycle.status }} ({{ cycle.paid }}/{{ cycle.totalSlots ?? totalSlots() }})
                  </span>
                </div>
              } @empty {
                <p class="text-sm text-slate-500 py-4 text-center">No cycles found for this group.</p>
              }
            </div>
          }
          @case ('MEMBERS') {
            <div class="divide-y divide-slate-200 dark:divide-slate-800">
              @for (slot of slots(); track slot.no) {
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
              } @empty {
                <p class="text-sm text-slate-500 py-4 text-center">No member slots found for this group.</p>
              }
            </div>
          }
          @case ('DRAWS') {
            <div class="space-y-3">
              @for (draw of draws(); track draw.cycle) {
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">Cycle #{{ draw.cycle }} Winner: {{ draw.winner }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">Method: {{ draw.method }} • {{ draw.date }}</p>
                  </div>
                  <span class="text-sm font-bold text-indigo-600 dark:text-indigo-400">{{ draw.amount | currency:'INR':'symbol':'1.0-0' }}</span>
                </div>
              } @empty {
                <p class="text-sm text-slate-500 py-4 text-center">No lucky draws recorded yet.</p>
              }
            </div>
          }
          @case ('PAYOUTS') {
            <div class="space-y-3">
              @for (payout of payouts(); track payout.id) {
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">{{ payout.member }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">{{ payout.details }}</p>
                  </div>
                  <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    {{ payout.status }}
                  </span>
                </div>
              } @empty {
                <p class="text-sm text-slate-500 py-4 text-center">No payouts recorded yet.</p>
              }
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class BisiGroupDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);

  protected readonly groupId = signal(this.route.snapshot.paramMap.get('id') ?? '');
  protected readonly activeTab = signal<DetailTab>('OVERVIEW');
  protected readonly groupName = signal('BISI Group');
  protected readonly installmentAmount = signal(0);
  protected readonly totalSlots = signal(0);
  protected readonly poolAmount = signal(0);
  protected readonly totalCollected = signal(0);
  protected readonly totalPaidOut = signal(0);
  protected readonly eligibleSlotsLeft = signal(0);

  protected readonly tabs: { key: DetailTab; label: string }[] = [
    { key: 'OVERVIEW', label: 'Overview' },
    { key: 'CYCLES', label: 'Cycles' },
    { key: 'MEMBERS', label: 'Members / Slots' },
    { key: 'DRAWS', label: 'Draws' },
    { key: 'PAYOUTS', label: 'Payouts' },
  ];

  protected readonly cycles = signal<GroupCycle[]>([]);
  protected readonly slots = signal<GroupSlot[]>([]);
  protected readonly draws = signal<GroupDraw[]>([]);
  protected readonly payouts = signal<GroupPayout[]>([]);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.groupId.set(id);
    this.api.get<GroupDetailResponse>(`/groups/${id}`).subscribe({
      next: (data) => {
        if (!data) return;
        this.groupName.set(data.name ?? 'BISI Group');
        this.installmentAmount.set(data.installmentAmount ?? 0);
        this.totalSlots.set(data.totalSlots ?? 0);
        this.poolAmount.set(data.poolAmount ?? 0);
        this.totalCollected.set(data.totalCollected ?? 0);
        this.totalPaidOut.set(data.totalPaidOut ?? 0);
        this.eligibleSlotsLeft.set(data.eligibleSlotsLeft ?? 0);
        this.cycles.set(Array.isArray(data.cycles) ? data.cycles : []);
        this.slots.set(Array.isArray(data.slots) ? data.slots : []);
        this.draws.set(Array.isArray(data.draws) ? data.draws : []);
        this.payouts.set(Array.isArray(data.payouts) ? data.payouts : []);
      },
      error: () => {
        this.cycles.set([]);
        this.slots.set([]);
        this.draws.set([]);
        this.payouts.set([]);
      },
    });
  }
}
