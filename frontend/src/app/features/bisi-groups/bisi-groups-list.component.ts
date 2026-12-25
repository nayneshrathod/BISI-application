import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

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
  startDate: string;
  endDate: string;
  frequency: string;
  status: 'ACTIVE' | 'COMPLETED' | 'DRAFT' | 'ARCHIVED';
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
            Manage savings circles, contributions, due days, and slot capacities.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="openDrawer()"
            class="min-h-[44px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-colors"
          >
            + Create BISI Group
          </button>
        }
      </div>

      <div class="flex flex-wrap gap-2">
        @for (s of ['ALL', 'ACTIVE', 'COMPLETED', 'DRAFT']; track s) {
          <button
            type="button"
            (click)="statusFilter.set(s)"
            class="min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors"
            [class]="statusFilter() === s
              ? 'bg-[#059669] text-white border-[#059669]'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-teal-500'"
          >
            {{ s === 'ALL' ? 'All Groups' : s }}
          </button>
        }
      </div>

      @if (errorMsg()) {
        <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {{ errorMsg() }}
        </div>
      }

      @if (loading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (n of [1, 2, 3]; track n) {
            <div class="card-surface p-5 space-y-3">
              <div class="skeleton-shimmer h-5 w-44"></div>
              <div class="skeleton-shimmer h-14 w-full"></div>
              <div class="skeleton-shimmer h-4 w-56"></div>
            </div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (group of filteredGroups(); track group.id) {
            <div class="card-surface p-5 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-2 mb-3">
                  <a
                    [routerLink]="['/bisi-groups', group.id]"
                    class="text-lg font-bold text-slate-900 dark:text-white hover:text-[#059669] dark:hover:text-[#059669]"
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
                    <p class="text-xs text-slate-500 dark:text-slate-400">{{ group.frequency }}</p>
                    <p class="font-semibold text-slate-900 dark:text-white">{{ group.monthlyAmount | currency:'INR':'symbol':'1.0-0' }}</p>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <p class="text-xs text-slate-500 dark:text-slate-400">Pool Value</p>
                    <p class="font-semibold text-[#059669] dark:text-[#059669]">{{ group.totalPool | currency:'INR':'symbol':'1.0-0' }}</p>
                  </div>
                </div>

                <p class="text-xs text-slate-500 dark:text-slate-400">
                  Cycle {{ group.currentCycle }} of {{ group.totalCycles }} • {{ group.totalSlots }} slots • Due day {{ group.dueDay }} ({{ group.graceDays }}d grace)
                </p>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {{ group.startDate }} → {{ group.endDate }}
                </p>
              </div>

              <div class="flex items-center gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <a
                  [routerLink]="['/bisi-groups', group.id]"
                  class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                >
                  Open Details
                </a>
                @if (isAdmin()) {
                  <button
                    type="button"
                    (click)="openDrawer(group)"
                    class="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Edit
                  </button>
                }
              </div>
            </div>
          } @empty {
            <div class="col-span-full text-center py-12 text-slate-500">No BISI groups found in database.</div>
          }
        </div>
      }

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
                <input [(ngModel)]="formName" name="name" required class="input-field" placeholder="e.g. Ganesh Festival BISI 2027" />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Installment (₹)</label>
                  <input [(ngModel)]="formMonthly" name="monthly" type="number" min="1" required class="input-field" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Total Slots</label>
                  <input [(ngModel)]="formSlots" name="slots" type="number" min="2" required class="input-field" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Frequency</label>
                  <select [(ngModel)]="formFrequency" name="frequency" class="input-field">
                    <option value="MONTHLY">Monthly</option>
                    <option value="BIWEEKLY">Bi-Weekly</option>
                    <option value="WEEKLY">Weekly</option>
                  </select>
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Start Date</label>
                  <input [(ngModel)]="formStartDate" name="startDate" type="date" required class="input-field" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Grace Days</label>
                  <input [(ngModel)]="formGraceDays" name="graceDays" type="number" min="0" max="30" required class="input-field" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select [(ngModel)]="formStatus" name="status" class="input-field">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>

              <div class="flex gap-2 pt-4">
                <button type="button" (click)="drawerOpen.set(false)" class="flex-1 btn-secondary">
                  Cancel
                </button>
                <button type="submit" [disabled]="saving()" class="flex-1 btn-primary">
                  {{ saving() ? 'Saving...' : 'Save Group' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class BisiGroupsListComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());

  protected readonly groups = signal<BisiGroupItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMsg = signal('');
  protected readonly statusFilter = signal<string>('ALL');

  protected readonly filteredGroups = computed(() => {
    const s = this.statusFilter();
    return s === 'ALL' ? this.groups() : this.groups().filter((g) => g.status === s);
  });

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);

  protected formName = '';
  protected formMonthly = 10000;
  protected formSlots = 10;
  protected formFrequency = 'MONTHLY';
  protected formStartDate = new Date().toISOString().slice(0, 10);
  protected formGraceDays = 3;
  protected formStatus: 'ACTIVE' | 'COMPLETED' | 'DRAFT' | 'ARCHIVED' = 'ACTIVE';

  ngOnInit(): void {
    this.loadGroups();
  }

  private loadGroups(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.api.get<Array<Record<string, unknown>>>('/groups').subscribe({
      next: (rows) => {
        this.groups.set((Array.isArray(rows) ? rows : []).map((r) => this.mapRow(r)));
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.detail ?? 'Failed to load BISI groups from server.');
        this.groups.set([]);
        this.loading.set(false);
      },
    });
  }

  private mapRow(r: Record<string, unknown>): BisiGroupItem {
    const amt = Number(r['installment_amount'] ?? 0);
    const slots = Number(r['total_slots'] ?? 0);
    return {
      id: String(r['id']),
      name: String(r['name'] ?? ''),
      monthlyAmount: amt,
      totalSlots: slots,
      totalPool: Number(r['total_pool'] ?? amt * slots),
      currentCycle: Number(r['current_cycle'] ?? 0),
      totalCycles: slots,
      dueDay: Number(r['due_day'] ?? 1),
      graceDays: Number(r['grace_period_days'] ?? 3),
      startDate: String(r['start_date'] ?? ''),
      endDate: String(r['end_date'] ?? ''),
      frequency: String(r['frequency'] ?? 'MONTHLY'),
      status: String(r['status'] ?? 'ACTIVE') as BisiGroupItem['status'],
    };
  }

  protected openDrawer(group?: BisiGroupItem): void {
    if (group) {
      this.editingId.set(group.id);
      this.formName = group.name;
      this.formMonthly = group.monthlyAmount;
      this.formSlots = group.totalSlots;
      this.formFrequency = group.frequency;
      this.formStartDate = group.startDate;
      this.formGraceDays = group.graceDays;
      this.formStatus = group.status;
    } else {
      this.editingId.set(null);
      this.formName = '';
      this.formMonthly = 10000;
      this.formSlots = 10;
      this.formFrequency = 'MONTHLY';
      this.formStartDate = new Date().toISOString().slice(0, 10);
      this.formGraceDays = 3;
      this.formStatus = 'ACTIVE';
    }
    this.drawerOpen.set(true);
  }

  protected saveGroup(): void {
    if (!this.formName.trim()) return;
    this.saving.set(true);
    const payload = {
      name: this.formName.trim(),
      installment_amount: this.formMonthly,
      total_slots: this.formSlots,
      frequency: this.formFrequency,
      start_date: this.formStartDate,
      grace_period_days: this.formGraceDays,
      status: this.formStatus,
    };
    const id = this.editingId();
    const req$ = id
      ? this.api.patch<Record<string, unknown>>(`/groups/${id}`, payload)
      : this.api.post<Record<string, unknown>>('/groups', payload);
    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.drawerOpen.set(false);
        this.loadGroups();
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMsg.set(err?.error?.detail ?? 'Failed to save BISI group.');
      },
    });
  }
}
