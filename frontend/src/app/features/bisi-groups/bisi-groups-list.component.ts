import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';

interface BisiGroupItem {
  id: string;
  name: string;
  monthlyAmount: number;
  totalSlots: number;
  totalPool: number;
  currentCycle: number;
  totalCycles: number;
  dueDay: number;
  graceDays: number;
  status: 'ACTIVE' | 'COMPLETED' | 'DRAFT';
}

@Component({
  selector: 'app-bisi-groups-list',
  standalone: true,
  imports: [CurrencyPipe, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">BISI Groups</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Manage savings circles, monthly contributions, due days, and slot capacities.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="openDrawer()"
            class="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
          >
            + Create BISI Group
          </button>
        }
      </div>

      <!-- Group cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (group of groups(); track group.id) {
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div class="flex items-start justify-between gap-2 mb-3">
                <a
                  [routerLink]="['/bisi-groups', group.id]"
                  class="text-lg font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  {{ group.name }}
                </a>
                <span
                  class="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0"
                  [class]="{
                    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300': group.status === 'ACTIVE',
                    'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300': group.status === 'COMPLETED',
                    'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300': group.status === 'DRAFT'
                  }"
                >
                  {{ group.status }}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-3 text-sm mb-4">
                <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p class="text-xs text-slate-500 dark:text-slate-400">Monthly</p>
                  <p class="font-semibold text-slate-900 dark:text-white">{{ group.monthlyAmount | currency:'INR':'symbol':'1.0-0' }}</p>
                </div>
                <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p class="text-xs text-slate-500 dark:text-slate-400">Pool Value</p>
                  <p class="font-semibold text-indigo-600 dark:text-indigo-400">{{ group.totalPool | currency:'INR':'symbol':'1.0-0' }}</p>
                </div>
              </div>

              <p class="text-xs text-slate-500 dark:text-slate-400">
                Cycle {{ group.currentCycle }} of {{ group.totalCycles }} • {{ group.totalSlots }} slots • Due day {{ group.dueDay }} ({{ group.graceDays }}d grace)
              </p>
            </div>

            <div class="flex items-center gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <a
                [routerLink]="['/bisi-groups', group.id]"
                class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors"
              >
                Open Details
              </a>
              <button
                type="button"
                (click)="openDrawer(group)"
                class="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Edit
              </button>
            </div>
          </div>
        } @empty {
          <div class="col-span-full text-center py-12 text-slate-500">No BISI groups yet. Create your first group!</div>
        }
      </div>

      <!-- Create / Edit Drawer -->
      @if (drawerOpen()) {
        <div class="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div class="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 shadow-2xl border-l border-slate-200 dark:border-slate-800">
            <div class="flex items-center justify-between mb-6">
              <h2 class="text-xl font-bold text-slate-900 dark:text-white">
                {{ editingId() ? 'Edit BISI Group' : 'Create BISI Group' }}
              </h2>
              <button
                type="button"
                (click)="drawerOpen.set(false)"
                class="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form (ngSubmit)="saveGroup()" class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Group Name</label>
                <input
                  [(ngModel)]="formName"
                  name="name"
                  required
                  class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  placeholder="e.g. Ganesh Festival BISI 2027"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Monthly Amount (₹)</label>
                  <input
                    [(ngModel)]="formMonthly"
                    name="monthly"
                    type="number"
                    min="500"
                    required
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Total Slots</label>
                  <input
                    [(ngModel)]="formSlots"
                    name="slots"
                    type="number"
                    min="2"
                    required
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Due Day (1-28)</label>
                  <input
                    [(ngModel)]="formDueDay"
                    name="dueDay"
                    type="number"
                    min="1"
                    max="28"
                    required
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Grace Days</label>
                  <input
                    [(ngModel)]="formGraceDays"
                    name="graceDays"
                    type="number"
                    min="0"
                    max="15"
                    required
                    class="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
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
                  Save Group
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class BisiGroupsListComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly groups = signal<BisiGroupItem[]>([
    {
      id: 'grp-1',
      name: 'Diwali Gold BISI 2026',
      monthlyAmount: 10000,
      totalSlots: 12,
      totalPool: 120000,
      currentCycle: 6,
      totalCycles: 12,
      dueDay: 5,
      graceDays: 3,
      status: 'ACTIVE',
    },
    {
      id: 'grp-2',
      name: 'Family Savings Circle',
      monthlyAmount: 20000,
      totalSlots: 10,
      totalPool: 200000,
      currentCycle: 3,
      totalCycles: 10,
      dueDay: 10,
      graceDays: 2,
      status: 'ACTIVE',
    },
    {
      id: 'grp-3',
      name: 'Pune Tech Friends BISI',
      monthlyAmount: 10000,
      totalSlots: 15,
      totalPool: 150000,
      currentCycle: 9,
      totalCycles: 15,
      dueDay: 12,
      graceDays: 5,
      status: 'ACTIVE',
    },
  ]);

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);

  protected formName = '';
  protected formMonthly = 10000;
  protected formSlots = 12;
  protected formDueDay = 5;
  protected formGraceDays = 3;

  protected openDrawer(group?: BisiGroupItem): void {
    if (group) {
      this.editingId.set(group.id);
      this.formName = group.name;
      this.formMonthly = group.monthlyAmount;
      this.formSlots = group.totalSlots;
      this.formDueDay = group.dueDay;
      this.formGraceDays = group.graceDays;
    } else {
      this.editingId.set(null);
      this.formName = '';
      this.formMonthly = 10000;
      this.formSlots = 12;
      this.formDueDay = 5;
      this.formGraceDays = 3;
    }
    this.drawerOpen.set(true);
  }

  protected saveGroup(): void {
    if (!this.formName.trim()) return;
    const id = this.editingId();
    if (id) {
      this.groups.update((list) =>
        list.map((g) =>
          g.id === id
            ? {
                ...g,
                name: this.formName.trim(),
                monthlyAmount: this.formMonthly,
                totalSlots: this.formSlots,
                totalCycles: this.formSlots,
                totalPool: this.formMonthly * this.formSlots,
                dueDay: this.formDueDay,
                graceDays: this.formGraceDays,
              }
            : g
        )
      );
    } else {
      const newGroup: BisiGroupItem = {
        id: `grp-${Date.now()}`,
        name: this.formName.trim(),
        monthlyAmount: this.formMonthly,
        totalSlots: this.formSlots,
        totalCycles: this.formSlots,
        totalPool: this.formMonthly * this.formSlots,
        currentCycle: 1,
        dueDay: this.formDueDay,
        graceDays: this.formGraceDays,
        status: 'ACTIVE',
      };
      this.groups.update((list) => [newGroup, ...list]);
    }
    this.drawerOpen.set(false);
  }
}
