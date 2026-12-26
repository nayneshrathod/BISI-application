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

interface MemberOption {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
}

@Component({
  selector: 'app-bisi-groups-list',
  standalone: true,
  imports: [CurrencyPipe, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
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
            class="btn-primary"
          >
            + Create BISI Group
          </button>
        }
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2">
          @for (s of ['ALL', 'ACTIVE', 'COMPLETED', 'DRAFT']; track s) {
            <button
              type="button"
              (click)="statusFilter.set(s)"
              class="min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
              [class]="statusFilter() === s
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-[var(--accent)]'"
            >
              {{ s === 'ALL' ? 'All Groups' : s }}
            </button>
          }
        </div>
        <div class="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1 gap-1">
          <button
            type="button"
            (click)="viewMode.set('CARD')"
            class="min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            [class]="viewMode() === 'CARD' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
          >
            Cards
          </button>
          <button
            type="button"
            (click)="viewMode.set('TABLE')"
            class="min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            [class]="viewMode() === 'TABLE' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
          >
            Rows
          </button>
        </div>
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
      } @else if (viewMode() === 'TABLE') {
        <div class="card-surface overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th class="px-4 py-3">Group Name</th>
                  <th class="px-4 py-3">Status</th>
                  <th class="px-4 py-3">Frequency</th>
                  <th class="px-4 py-3 text-right">Installment</th>
                  <th class="px-4 py-3 text-right">Pool Value</th>
                  <th class="px-4 py-3">Slots / Cycle</th>
                  <th class="px-4 py-3">Timeline</th>
                  <th class="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-color)]">
                @for (group of filteredGroups(); track group.id) {
                  <tr class="hover:bg-[var(--bg-muted)]/60">
                    <td class="px-4 py-3 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      <a [routerLink]="['/bisi-groups', group.id]" class="hover:text-[var(--accent)]">{{ group.name }}</a>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      <span
                        class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                        [class]="{
                          'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300': group.status === 'ACTIVE',
                          'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300': group.status === 'COMPLETED',
                          'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300': group.status === 'DRAFT'
                        }"
                      >{{ group.status }}</span>
                    </td>
                    <td class="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">{{ group.frequency }}</td>
                    <td class="px-4 py-3 text-right font-mono text-[var(--text-primary)] whitespace-nowrap">{{ group.monthlyAmount | currency:'INR':'symbol':'1.0-0' }}</td>
                    <td class="px-4 py-3 text-right font-mono font-semibold text-[var(--accent)] whitespace-nowrap">{{ group.totalPool | currency:'INR':'symbol':'1.0-0' }}</td>
                    <td class="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">{{ group.totalSlots }} slots • C{{ group.currentCycle }}/{{ group.totalCycles }}</td>
                    <td class="px-4 py-3 text-xs text-[var(--text-muted)] whitespace-nowrap">{{ group.startDate }} → {{ group.endDate }}</td>
                    <td class="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <a [routerLink]="['/bisi-groups', group.id]" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors">Open</a>
                      @if (isAdmin()) {
                        <button type="button" (click)="openDrawer(group)" class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">Edit</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="px-4 py-10 text-center text-[var(--text-muted)]">No BISI groups found in database.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (group of filteredGroups(); track group.id) {
            <div class="card-surface p-5 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-2 mb-3">
                  <a
                    [routerLink]="['/bisi-groups', group.id]"
                    class="text-lg font-bold text-slate-900 dark:text-white hover:text-[var(--accent)]"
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
                    <p class="font-semibold text-[var(--accent)]">{{ group.totalPool | currency:'INR':'symbol':'1.0-0' }}</p>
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
                  <input [(ngModel)]="formMonthly" name="monthly" type="number" min="1" required [disabled]="isLockedGroup()" class="input-field disabled:opacity-60 disabled:cursor-not-allowed" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Total Slots</label>
                  <input [(ngModel)]="formSlots" name="slots" type="number" min="2" required [disabled]="isLockedGroup()" class="input-field disabled:opacity-60 disabled:cursor-not-allowed" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Frequency</label>
                  <select [(ngModel)]="formFrequency" name="frequency" [disabled]="isLockedGroup()" class="input-field disabled:opacity-60 disabled:cursor-not-allowed">
                    <option value="MONTHLY">Monthly</option>
                    <option value="BIWEEKLY">Bi-Weekly</option>
                    <option value="WEEKLY">Weekly</option>
                  </select>
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Start Date</label>
                  <input [(ngModel)]="formStartDate" name="startDate" type="date" required [disabled]="isLockedGroup()" class="input-field disabled:opacity-60 disabled:cursor-not-allowed" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Grace Days</label>
                  <input [(ngModel)]="formGraceDays" name="graceDays" type="number" min="0" max="30" required class="input-field" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select [(ngModel)]="formStatus" name="status" [disabled]="isLockedGroup()" class="input-field disabled:opacity-60 disabled:cursor-not-allowed">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  [(ngModel)]="formDescription"
                  name="description"
                  rows="2"
                  placeholder="Optional group notes or rules..."
                  class="input-field"
                ></textarea>
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">WhatsApp Group Link</label>
                <input
                  [(ngModel)]="formWhatsappLink"
                  name="whatsappGroupLink"
                  type="url"
                  placeholder="https://chat.whatsapp.com/..."
                  class="input-field"
                />
              </div>

              @if (!editingId()) {
                <div class="pt-3 border-t" style="border-color: var(--border-color)">
                  <div class="flex items-center justify-between mb-2">
                    <div>
                      <h3 class="text-sm font-semibold" style="color: var(--text-primary)">Select Members</h3>
                      <p class="text-xs" style="color: var(--text-secondary)">
                        {{ selectedMemberIds().length }} / {{ formSlots }} selected
                        @if (selectedMemberIds().length >= formSlots && formSlots > 0) {
                          <span class="ml-1 font-medium text-amber-600 dark:text-amber-400">· All slots filled</span>
                        }
                      </p>
                    </div>
                    <button
                      type="button"
                      (click)="toggleInlineMemberForm()"
                      class="btn-secondary !min-h-[34px] !px-3 !py-1 text-xs"
                    >
                      {{ showInlineMemberForm() ? 'Close' : '+ Create New Member' }}
                    </button>
                  </div>

                  @if (showInlineMemberForm()) {
                    <div
                      class="card-surface p-3 mb-3 space-y-2.5 border"
                      style="background-color: var(--bg-surface); border-color: var(--border-color)"
                    >
                      <p class="text-xs font-semibold" style="color: var(--text-primary)">New Member Details</p>

                      @if (inlineMemberError()) {
                        <div class="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                          {{ inlineMemberError() }}
                        </div>
                      }

                      <div>
                        <label class="block text-xs font-medium mb-1" style="color: var(--text-secondary)">Full Name *</label>
                        <input
                          [(ngModel)]="newMemberName"
                          name="newMemberName"
                          type="text"
                          class="input-field !min-h-[38px] text-sm"
                          placeholder="e.g. Rajesh Patil"
                        />
                      </div>

                      <div class="grid grid-cols-2 gap-2">
                        <div>
                          <label class="block text-xs font-medium mb-1" style="color: var(--text-secondary)">Phone *</label>
                          <input
                            [(ngModel)]="newMemberPhone"
                            name="newMemberPhone"
                            type="tel"
                            class="input-field !min-h-[38px] text-sm"
                            placeholder="9876543210"
                          />
                        </div>
                        <div>
                          <label class="block text-xs font-medium mb-1" style="color: var(--text-secondary)">Language</label>
                          <select
                            [(ngModel)]="newMemberLang"
                            name="newMemberLang"
                            class="input-field !min-h-[38px] text-sm"
                          >
                            <option value="EN">English (EN)</option>
                            <option value="HI">Hindi (HI)</option>
                            <option value="MR">Marathi (MR)</option>
                          </select>
                        </div>
                      </div>

                      <div class="grid grid-cols-2 gap-2">
                        <div>
                          <label class="block text-xs font-medium mb-1" style="color: var(--text-secondary)">Email</label>
                          <input
                            [(ngModel)]="newMemberEmail"
                            name="newMemberEmail"
                            type="email"
                            class="input-field !min-h-[38px] text-sm"
                            placeholder="name@example.com"
                          />
                        </div>
                        <div>
                          <label class="block text-xs font-medium mb-1" style="color: var(--text-secondary)">Password</label>
                          <input
                            [(ngModel)]="newMemberPassword"
                            name="newMemberPassword"
                            type="password"
                            class="input-field !min-h-[38px] text-sm"
                            placeholder="Default: bisi123"
                          />
                        </div>
                      </div>

                      <div class="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          (click)="showInlineMemberForm.set(false)"
                          class="btn-secondary !min-h-[34px] !px-3 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          [disabled]="creatingMember()"
                          (click)="createInlineMember()"
                          class="btn-primary !min-h-[34px] !px-3 text-xs"
                        >
                          {{ creatingMember() ? 'Adding...' : 'Add & Select' }}
                        </button>
                      </div>
                    </div>
                  }

                  @if (loadingMembers()) {
                    <div class="space-y-2 py-2">
                      <div class="skeleton-shimmer h-9 w-full"></div>
                      <div class="skeleton-shimmer h-9 w-full"></div>
                    </div>
                  } @else if (availableMembers().length === 0) {
                    <p class="text-xs py-3 text-center rounded-xl border border-dashed" style="color: var(--text-secondary); border-color: var(--border-color)">
                      No existing members found. Click "+ Create New Member" to add one.
                    </p>
      } @else {
                    <div
                      class="max-h-48 overflow-y-auto rounded-xl border divide-y"
                      style="background-color: var(--bg-surface); border-color: var(--border-color)"
                    >
                      <label
                        class="flex items-center gap-3 px-3 py-2 cursor-pointer text-xs font-semibold uppercase tracking-wide sticky top-0 z-10"
                        style="background-color: var(--bg-muted); color: var(--text-secondary); border-color: var(--border-color)"
                      >
                        <input
                          type="checkbox"
                          [checked]="allMembersSelected()"
                          (change)="toggleSelectAllMembers()"
                          class="h-4 w-4 rounded accent-[var(--accent)]"
                        />
                        <span>Select All (up to {{ formSlots }} slots)</span>
                      </label>
                      @for (member of availableMembers(); track member.id) {
                        <label
                          class="flex items-center gap-3 px-3 py-2 cursor-pointer text-sm hover:opacity-90"
                          style="border-color: var(--border-color)"
                        >
                          <input
                            type="checkbox"
                            [checked]="isMemberSelected(member.id)"
                            [disabled]="!isMemberSelected(member.id) && selectedMemberIds().length >= formSlots"
                            (change)="toggleMemberSelection(member.id)"
                            class="h-4 w-4 rounded accent-[var(--accent)] disabled:opacity-40"
                          />
                          <div class="min-w-0 flex-1">
                            <p class="font-medium truncate" style="color: var(--text-primary)">{{ member.fullName }}</p>
                            <p class="text-xs truncate" style="color: var(--text-secondary)">
                              {{ member.phone }}@if (member.email) { · {{ member.email }} }
                            </p>
                          </div>
                        </label>
                      }
                    </div>
                  }
                </div>
              }

              <div class="flex gap-2 pt-4">
                <button type="button" (click)="drawerOpen.set(false)" class="flex-1 btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="saving() || (!editingId() && selectedMemberIds().length > formSlots)"
                  class="flex-1 btn-primary"
                >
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
  protected readonly viewMode = signal<'CARD' | 'TABLE'>('TABLE');

  protected readonly filteredGroups = computed(() => {
    const s = this.statusFilter();
    return s === 'ALL' ? this.groups() : this.groups().filter((g) => g.status === s);
  });

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected isLockedGroup(): boolean {
    return !!this.editingId() && (this.formStatus === 'ACTIVE' || this.formStatus === 'COMPLETED');
  }

  protected readonly availableMembers = signal<MemberOption[]>([]);
  protected readonly selectedMemberIds = signal<string[]>([]);
  protected readonly loadingMembers = signal(false);
  protected readonly showInlineMemberForm = signal(false);
  protected readonly creatingMember = signal(false);
  protected readonly inlineMemberError = signal('');

  protected newMemberName = '';
  protected newMemberPhone = '';
  protected newMemberEmail = '';
  protected newMemberPassword = '';
  protected newMemberLang: 'EN' | 'HI' | 'MR' = 'EN';
  protected formDescription = '';
  protected formWhatsappLink = '';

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
      this.formDescription = String((group as unknown as Record<string, unknown>)['description'] ?? '');
      this.formWhatsappLink = String((group as unknown as Record<string, unknown>)['whatsappGroupLink'] ?? '');
    } else {
      this.editingId.set(null);
      this.formName = '';
      this.formMonthly = 10000;
      this.formSlots = 10;
      this.formFrequency = 'MONTHLY';
      this.formStartDate = new Date().toISOString().slice(0, 10);
      this.formGraceDays = 3;
      this.formStatus = 'ACTIVE';
      this.formDescription = '';
      this.formWhatsappLink = '';
      this.selectedMemberIds.set([]);
      this.showInlineMemberForm.set(false);
      this.inlineMemberError.set('');
      this.resetInlineMemberFields();
      this.loadMembers();
    }
    this.drawerOpen.set(true);
  }

  private loadMembers(): void {
    this.loadingMembers.set(true);
    this.api.get<Array<Record<string, unknown>>>('/slots').subscribe({
      next: (rows) => {
        const seen = new Set<string>();
        const unique: MemberOption[] = [];
        for (const r of Array.isArray(rows) ? rows : []) {
          const fullName = String(r['memberName'] ?? r['member_name'] ?? r['full_name'] ?? r['name'] ?? '').trim();
          const phone = String(r['phone'] ?? r['member_phone'] ?? '').trim();
          const id = String(r['member_id'] ?? r['user_id'] ?? r['id'] ?? phone ?? fullName).trim();
          if (!id || !fullName || seen.has(id)) continue;
          seen.add(id);
          unique.push({
            id,
            fullName,
            phone,
            email: r['member_email'] || r['email'] ? String(r['member_email'] ?? r['email']) : undefined,
          });
        }
        this.availableMembers.set(unique);
        this.loadingMembers.set(false);
      },
      error: () => {
        this.availableMembers.set([]);
        this.loadingMembers.set(false);
      },
    });
  }

  protected isMemberSelected(id: string): boolean {
    return this.selectedMemberIds().includes(id);
  }

  protected allMembersSelected(): boolean {
    const avail = this.availableMembers();
    if (avail.length === 0) return false;
    const cap = Math.min(avail.length, Math.max(0, Number(this.formSlots) || avail.length));
    return this.selectedMemberIds().length >= cap;
  }

  protected toggleSelectAllMembers(): void {
    if (this.allMembersSelected()) {
      this.selectedMemberIds.set([]);
      return;
    }
    const max = Math.max(0, Number(this.formSlots) || 0);
    const ids = this.availableMembers().slice(0, max > 0 ? max : undefined).map((m) => m.id);
    this.selectedMemberIds.set(ids);
  }

  protected toggleMemberSelection(id: string): void {
    const current = this.selectedMemberIds();
    this.selectedMemberIds.set(
      current.includes(id) ? current.filter((m) => m !== id) : [...current, id]
    );
  }

  protected toggleInlineMemberForm(): void {
    this.inlineMemberError.set('');
    this.showInlineMemberForm.update((v) => !v);
  }

  private resetInlineMemberFields(): void {
    this.newMemberName = '';
    this.newMemberPhone = '';
    this.newMemberEmail = '';
    this.newMemberPassword = '';
    this.newMemberLang = 'EN';
  }

  protected createInlineMember(): void {
    const fullName = this.newMemberName.trim();
    const phone = this.newMemberPhone.trim();
    if (!fullName || !phone) {
      this.inlineMemberError.set('Full name and phone are required.');
      return;
    }
    this.creatingMember.set(true);
    this.inlineMemberError.set('');
    const payload = {
      full_name: fullName,
      phone,
      email: this.newMemberEmail.trim() || undefined,
      password: this.newMemberPassword.trim() || 'bisi123',
      preferred_lang: this.newMemberLang,
    };
    this.api.post<Record<string, unknown>>('/slots/add-member', payload).subscribe({
      next: (res) => {
        const createdId = String(res?.['member_id'] ?? res?.['user_id'] ?? res?.['id'] ?? phone);
        const newMember: MemberOption = {
          id: createdId,
          fullName: String(res?.['full_name'] ?? res?.['member_name'] ?? fullName),
          phone: String(res?.['phone'] ?? res?.['member_phone'] ?? phone),
          email: payload.email,
        };
        this.availableMembers.update((list) =>
          list.some((m) => m.id === newMember.id) ? list : [newMember, ...list]
        );
        this.selectedMemberIds.update((ids) =>
          ids.includes(newMember.id) ? ids : [...ids, newMember.id]
        );
        this.creatingMember.set(false);
        this.showInlineMemberForm.set(false);
        this.resetInlineMemberFields();
      },
      error: (err) => {
        this.creatingMember.set(false);
        this.inlineMemberError.set(err?.error?.detail ?? 'Failed to create member.');
      },
    });
  }

  protected saveGroup(): void {
    if (!this.formName.trim()) return;
    const id = this.editingId();
    if (!id && this.selectedMemberIds().length > this.formSlots) {
      this.errorMsg.set('Selected members cannot exceed total slots.');
      return;
    }
    this.saving.set(true);
    const payload: Record<string, unknown> = {
      name: this.formName.trim(),
      installment_amount: this.formMonthly,
      total_slots: this.formSlots,
      frequency: this.formFrequency,
      start_date: this.formStartDate,
      grace_period_days: this.formGraceDays,
      status: this.formStatus,
      description: this.formDescription.trim() || null,
      whatsapp_group_link: this.formWhatsappLink.trim() || null,
    };
    if (!id && this.selectedMemberIds().length > 0) {
      payload['member_ids'] = this.selectedMemberIds();
    }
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
