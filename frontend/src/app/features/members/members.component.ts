import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthStore } from '../../core/auth/auth.store';

interface GroupOption {
  id: string;
  name: string;
}

interface MemberSlot {
  id: string;
  slotNo: number;
  memberName: string;
  phone: string;
  whatsappPhone: string;
  email: string;
  avatarUrl: string | null;
  address: string;
  aadhaarMasked: string;
  panNo: string;
  kycStatus: 'VERIFIED' | 'PENDING';
  signatureOnFile: boolean;
  groupName: string;
  installment: number;
  paidCycles: number;
  totalCycles: number;
  totalPaid: number;
  pendingAmount: number;
  lastPaidDate: string;
  nextDueDate: string;
  daysUntilDue: number;
  drawStatus: 'ELIGIBLE' | 'WON';
  wonCycle?: number;
  transferHistory: string[];
}

@Component({
  selector: 'app-members',
  standalone: true,
  imports: [FormsModule, CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto animate-fade-in">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">Members &amp; Slots</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Member directory with complete payment history, draw status, one-click WhatsApp details, and auditable slot transfers.
          </p>
        </div>
        @if (auth.isAdmin()) {
          <button
            type="button"
            (click)="openAddMember()"
            class="btn-primary inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            + Add Member
          </button>
        }
      </div>

      @if (successMessage()) {
        <div
          class="rounded-xl px-4 py-3 text-sm font-medium border flex items-center justify-between gap-2"
          style="background-color: var(--bg-surface); border-color: #059669; color: var(--text-primary);"
        >
          <span>{{ successMessage() }}</span>
          <button
            type="button"
            (click)="successMessage.set(null)"
            class="text-xs font-semibold"
            style="color: var(--text-secondary);"
          >
            ✕
          </button>
        </div>
      }

      <!-- Group Filter & Search Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2">
          @for (g of groupFilters(); track g) {
            <button
              type="button"
              (click)="selectedGroup.set(g)"
              class="min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors border"
              [class]="selectedGroup() === g
                ? 'bg-[#059669] text-white border-[#059669]'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-teal-500'"
            >
              {{ g }}
            </button>
          }
        </div>
        <input
          type="search"
          [ngModel]="searchQuery()"
          (ngModelChange)="searchQuery.set($event)"
          placeholder="Search member or phone..."
          class="input-field sm:max-w-xs"
        />
      </div>

      <!-- Members Table (Clickable Rows, Sticky Header, Bounded Scroll) -->
      <div class="card-surface overflow-hidden">
        <div class="overflow-auto max-h-[520px]">
          <table class="w-full text-left text-sm">
            <thead class="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th class="px-4 py-3 font-semibold">Member</th>
                <th class="px-4 py-3 font-semibold">BISI Group</th>
                <th class="px-4 py-3 font-semibold">Slot</th>
                <th class="px-4 py-3 font-semibold">Cycles</th>
                <th class="px-4 py-3 font-semibold">Total Paid</th>
                <th class="px-4 py-3 font-semibold">Pending</th>
                <th class="px-4 py-3 font-semibold">Draw</th>
                <th class="px-4 py-3 font-semibold">KYC</th>
                <th class="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
              @for (m of filteredMembers(); track m.id) {
                <tr
                  (click)="detailTarget.set(m)"
                  class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td class="px-4 py-3">
                    <div class="flex items-center gap-3">
                      <div class="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/40 text-[#047857] dark:text-teal-300 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0 border border-teal-200 dark:border-teal-800">
                        @if (m.avatarUrl) {
                          <img [src]="m.avatarUrl" [alt]="m.memberName" class="w-full h-full object-cover" />
                        } @else {
                          {{ m.memberName.slice(0, 2).toUpperCase() }}
                        }
                      </div>
                      <div>
                        <p class="font-semibold text-slate-900 dark:text-white">{{ m.memberName }}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">{{ m.phone }}</p>
                      </div>
                    </div>
                  </td>
                  <td class="px-4 py-3 text-slate-700 dark:text-slate-300">{{ m.groupName }}</td>
                  <td class="px-4 py-3">
                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300">
                      #{{ m.slotNo }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-slate-700 dark:text-slate-300 font-medium">
                    {{ m.paidCycles }} / {{ m.totalCycles }}
                  </td>
                  <td class="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">
                    {{ m.totalPaid | currency:'INR':'symbol':'1.0-0' }}
                  </td>
                  <td class="px-4 py-3 font-semibold" [class]="m.pendingAmount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'">
                    {{ m.pendingAmount | currency:'INR':'symbol':'1.0-0' }}
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      [class]="m.drawStatus === 'WON'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'"
                    >
                      {{ m.drawStatus === 'WON' ? 'Won #' + m.wonCycle : 'Eligible' }}
                    </span>
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      [class]="m.kycStatus === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'"
                    >
                      {{ m.kycStatus }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right">
                    <div class="inline-flex items-center gap-2" (click)="$event.stopPropagation()">
                      <a
                        [href]="getWhatsappUrl(m)"
                        target="_blank"
                        rel="noopener"
                        class="min-h-[34px] px-3 inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        (click)="openTransfer(m)"
                        class="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Transfer
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9" class="px-4 py-8 text-center text-sm text-slate-500">
                    No members match your filter.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Member Details Modal -->
      @if (detailTarget(); as d) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div class="w-full max-w-md card-surface p-6 shadow-2xl space-y-4">
            <div class="flex items-start justify-between">
              <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-[#047857] dark:text-teal-300 flex items-center justify-center text-sm font-bold overflow-hidden shrink-0 border border-teal-200 dark:border-teal-800">
                  @if (d.avatarUrl) {
                    <img [src]="d.avatarUrl" [alt]="d.memberName" class="w-full h-full object-cover" />
                  } @else {
                    {{ d.memberName.slice(0, 2).toUpperCase() }}
                  }
                </div>
                <div>
                  <h2 class="text-lg font-bold text-slate-900 dark:text-white">{{ d.memberName }}</h2>
                  <p class="text-xs text-slate-500 dark:text-slate-400">{{ d.phone }} • {{ d.groupName }} (Slot #{{ d.slotNo }})</p>
                </div>
              </div>
              <button
                type="button"
                (click)="detailTarget.set(null)"
                class="text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white px-2"
              >
                ✕
              </button>
            </div>

            <div class="space-y-2 text-sm">
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Installment Amount</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ d.installment | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Paid Cycles</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ d.paidCycles }} / {{ d.totalCycles }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Total Paid So Far</span>
                <span class="font-semibold text-emerald-600 dark:text-emerald-400">{{ d.totalPaid | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Pending Amount</span>
                <span class="font-semibold text-rose-600 dark:text-rose-400">{{ d.pendingAmount | currency:'INR':'symbol':'1.0-0' }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Last Payment Date</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ d.lastPaidDate }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span class="text-slate-500 dark:text-slate-400">Next Due Date</span>
                <span class="font-semibold text-slate-900 dark:text-white">{{ d.nextDueDate }} ({{ d.daysUntilDue }} days)</span>
              </div>
              <div class="pt-2">
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">KYC &amp; Self-Declaration</span>
                  <span
                    class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    [class]="d.kycStatus === 'VERIFIED'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'"
                  >
                    {{ d.kycStatus }}
                  </span>
                </div>
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                  <p><span class="text-slate-500 dark:text-slate-400">WhatsApp:</span> <span class="font-semibold text-slate-900 dark:text-white">{{ d.whatsappPhone }}</span></p>
                  <p><span class="text-slate-500 dark:text-slate-400">Email:</span> <span class="font-semibold text-slate-900 dark:text-white">{{ d.email }}</span></p>
                  <p><span class="text-slate-500 dark:text-slate-400">Address:</span> <span class="font-semibold text-slate-900 dark:text-white">{{ d.address }}</span></p>
                  <p><span class="text-slate-500 dark:text-slate-400">Aadhaar:</span> <span class="font-semibold text-slate-900 dark:text-white">{{ d.aadhaarMasked }}</span> • <span class="text-slate-500 dark:text-slate-400">PAN:</span> <span class="font-semibold text-slate-900 dark:text-white">{{ d.panNo }}</span></p>
                  <p><span class="text-slate-500 dark:text-slate-400">Digital Signature:</span> <span class="font-semibold" [class]="d.signatureOnFile ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'">{{ d.signatureOnFile ? 'On File ✓' : 'Pending' }}</span></p>
                </div>
              </div>
            </div>

            <div class="flex gap-2 pt-2">
              <button
                type="button"
                (click)="detailTarget.set(null)"
                class="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Close
              </button>
              <a
                [href]="getWhatsappUrl(d)"
                target="_blank"
                rel="noopener"
                class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Send WhatsApp
              </a>
            </div>
          </div>
        </div>
      }

      <!-- Add Member Modal -->
      @if (showAddModal()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            class="w-full max-w-md card-surface p-6 shadow-2xl space-y-4 border"
            style="background-color: var(--bg-surface); border-color: var(--border-color); color: var(--text-primary);"
          >
            <div class="flex items-start justify-between">
              <div>
                <h2 class="text-lg font-bold" style="color: var(--text-primary);">Add New Member</h2>
                <p class="text-xs" style="color: var(--text-secondary);">
                  Create a member account and optionally assign them to a BISI group.
                </p>
              </div>
              <button
                type="button"
                (click)="closeAddMember()"
                class="text-sm font-semibold px-2"
                style="color: var(--text-secondary);"
              >
                ✕
              </button>
            </div>

            @if (addError()) {
              <div class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                {{ addError() }}
              </div>
            }

            <form (ngSubmit)="submitAddMember()" class="space-y-3.5">
              <div>
                <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">
                  Full Name <span class="text-rose-500">*</span>
                </label>
                <input
                  [(ngModel)]="newMemberFullName"
                  name="full_name"
                  required
                  placeholder="Enter full name"
                  class="input-field"
                />
              </div>

              <div>
                <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">
                  Phone <span class="text-rose-500">*</span>
                </label>
                <input
                  [(ngModel)]="newMemberPhone"
                  name="phone"
                  type="tel"
                  required
                  placeholder="10-digit mobile number"
                  class="input-field"
                />
              </div>

              <div>
                <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">
                  Email <span class="text-xs font-normal" style="color: var(--text-secondary);">(optional)</span>
                </label>
                <input
                  [(ngModel)]="newMemberEmail"
                  name="email"
                  type="email"
                  placeholder="member@example.com"
                  class="input-field"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">Password</label>
                  <input
                    [(ngModel)]="newMemberPassword"
                    name="password"
                    type="text"
                    required
                    class="input-field"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">Preferred Language</label>
                  <select
                    [(ngModel)]="newMemberLang"
                    name="preferred_lang"
                    class="input-field"
                  >
                    <option value="EN">EN - English</option>
                    <option value="HI">HI - Hindi</option>
                    <option value="MR">MR - Marathi</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium mb-1" style="color: var(--text-primary);">
                  BISI Group <span class="text-xs font-normal" style="color: var(--text-secondary);">(optional)</span>
                </label>
                <select
                  [(ngModel)]="newMemberGroupId"
                  name="group_id"
                  class="input-field"
                >
                  <option value="">-- No group assigned --</option>
                  @for (g of availableGroups(); track g.id) {
                    <option [value]="g.id">{{ g.name }}</option>
                  }
                </select>
              </div>

              <div class="flex gap-2 pt-2">
                <button
                  type="button"
                  (click)="closeAddMember()"
                  [disabled]="addingMember()"
                  class="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="addingMember() || !newMemberFullName.trim() || !newMemberPhone.trim()"
                  class="btn-primary flex-1 disabled:opacity-60"
                >
                  {{ addingMember() ? 'Saving...' : 'Add Member' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Transfer Modal -->
      @if (transferTarget(); as t) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div class="w-full max-w-md card-surface p-6 shadow-2xl">
            <h2 class="text-lg font-bold text-slate-900 dark:text-white mb-1">
              Transfer Slot #{{ t.slotNo }}
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Current owner: {{ t.memberName }} • Previous history will be preserved.
            </p>
            <form (ngSubmit)="confirmTransfer()" class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">New Member Name</label>
                <input
                  [(ngModel)]="newOwnerName"
                  name="newOwner"
                  required
                  class="input-field"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">New Phone</label>
                <input
                  [(ngModel)]="newOwnerPhone"
                  name="newPhone"
                  required
                  class="input-field"
                />
              </div>
              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="transferTarget.set(null)"
                  class="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm dark:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="flex-1 min-h-[44px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class MembersComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthStore);

  protected readonly members = signal<MemberSlot[]>([]);
  protected readonly availableGroups = signal<GroupOption[]>([]);
  protected readonly loading = signal<boolean>(false);
  protected readonly error = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly showAddModal = signal<boolean>(false);
  protected readonly addingMember = signal<boolean>(false);
  protected readonly addError = signal<string | null>(null);

  protected newMemberFullName = '';
  protected newMemberPhone = '';
  protected newMemberEmail = '';
  protected newMemberPassword = 'bisi123';
  protected newMemberLang: 'EN' | 'HI' | 'MR' = 'EN';
  protected newMemberGroupId = '';

  ngOnInit(): void {
    this.loadSlots();
    if (this.auth.isAdmin()) {
      this.loadGroups();
    }
  }

  private loadGroups(): void {
    this.api.get<unknown[] | { items?: unknown[]; data?: unknown[]; groups?: unknown[] }>('/groups').subscribe({
      next: (res) => {
        const rawList = Array.isArray(res) ? res : (res?.items ?? res?.data ?? res?.groups ?? []);
        const mapped: GroupOption[] = rawList
          .map((item) => {
            const g = item as Record<string, unknown>;
            return {
              id: String(g['id'] ?? g['group_id'] ?? ''),
              name: String(g['name'] ?? g['group_name'] ?? 'BISI Group'),
            };
          })
          .filter((g) => g.id);
        this.availableGroups.set(mapped);
      },
      error: () => {
        // Non-blocking: dropdown stays optional if groups fail to load
      },
    });
  }

  protected openAddMember(): void {
    this.addError.set(null);
    this.newMemberFullName = '';
    this.newMemberPhone = '';
    this.newMemberEmail = '';
    this.newMemberPassword = 'bisi123';
    this.newMemberLang = 'EN';
    this.newMemberGroupId = '';
    if (this.availableGroups().length === 0) {
      this.loadGroups();
    }
    this.showAddModal.set(true);
  }

  protected closeAddMember(): void {
    this.showAddModal.set(false);
    this.addError.set(null);
  }

  protected submitAddMember(): void {
    const fullName = this.newMemberFullName.trim();
    const phone = this.newMemberPhone.trim();
    if (!fullName || !phone) {
      this.addError.set('Full name and phone are required.');
      return;
    }

    this.addingMember.set(true);
    this.addError.set(null);

    const payload: Record<string, string> = {
      full_name: fullName,
      phone,
      password: this.newMemberPassword.trim() || 'bisi123',
      preferred_lang: this.newMemberLang,
    };
    const email = this.newMemberEmail.trim();
    if (email) {
      payload['email'] = email;
    }
    if (this.newMemberGroupId) {
      payload['group_id'] = this.newMemberGroupId;
    }

    this.api.post('/slots/add-member', payload).subscribe({
      next: () => {
        this.addingMember.set(false);
        this.showAddModal.set(false);
        this.successMessage.set(`Member "${fullName}" added successfully.`);
        this.loadSlots();
        setTimeout(() => {
          if (this.successMessage() === `Member "${fullName}" added successfully.`) {
            this.successMessage.set(null);
          }
        }, 4000);
      },
      error: (err) => {
        this.addingMember.set(false);
        const msg = err?.error?.detail || err?.error?.message || 'Failed to add member. Please try again.';
        this.addError.set(String(msg));
      },
    });
  }

  private loadSlots(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.get<MemberSlot[] | { items?: unknown[]; data?: unknown[]; slots?: unknown[] }>('/slots').subscribe({
      next: (res) => {
        const rawList = Array.isArray(res) ? res : (res?.items ?? res?.data ?? res?.slots ?? []);
        const mapped: MemberSlot[] = rawList.map((item) => {
          const r = item as Record<string, unknown>;
          return {
            id: String(r['id'] ?? r['slot_id'] ?? ''),
            slotNo: Number(r['slotNo'] ?? r['slot_no'] ?? 0),
            memberName: String(r['memberName'] ?? r['member_name'] ?? r['full_name'] ?? 'Unknown Member'),
            phone: String(r['phone'] ?? r['calling_phone'] ?? ''),
            whatsappPhone: String(r['whatsappPhone'] ?? r['whatsapp_phone'] ?? r['phone'] ?? ''),
            email: String(r['email'] ?? ''),
            avatarUrl: r['avatarUrl'] ? String(r['avatarUrl']) : (r['avatar_url'] ? String(r['avatar_url']) : null),
            address: String(r['address'] ?? ''),
            aadhaarMasked: String(r['aadhaarMasked'] ?? r['aadhaar_masked'] ?? ''),
            panNo: String(r['panNo'] ?? r['pan_no'] ?? ''),
            kycStatus: (String(r['kycStatus'] ?? r['kyc_status'] ?? 'PENDING').toUpperCase() === 'VERIFIED' ? 'VERIFIED' : 'PENDING'),
            signatureOnFile: Boolean(r['signatureOnFile'] ?? r['signature_on_file'] ?? false),
            groupName: String(r['groupName'] ?? r['group_name'] ?? 'BISI Group'),
            installment: Number(r['installment'] ?? r['installment_amount'] ?? 0),
            paidCycles: Number(r['paidCycles'] ?? r['paid_cycles'] ?? 0),
            totalCycles: Number(r['totalCycles'] ?? r['total_cycles'] ?? 0),
            totalPaid: Number(r['totalPaid'] ?? r['total_paid'] ?? 0),
            pendingAmount: Number(r['pendingAmount'] ?? r['pending_amount'] ?? 0),
            lastPaidDate: String(r['lastPaidDate'] ?? r['last_paid_date'] ?? '-'),
            nextDueDate: String(r['nextDueDate'] ?? r['next_due_date'] ?? '-'),
            daysUntilDue: Number(r['daysUntilDue'] ?? r['days_until_due'] ?? 0),
            drawStatus: (String(r['drawStatus'] ?? r['draw_status'] ?? 'ELIGIBLE').toUpperCase() === 'WON' ? 'WON' : 'ELIGIBLE'),
            wonCycle: r['wonCycle'] !== undefined ? Number(r['wonCycle']) : (r['won_cycle'] !== undefined ? Number(r['won_cycle']) : undefined),
            transferHistory: Array.isArray(r['transferHistory'])
              ? (r['transferHistory'] as string[])
              : (Array.isArray(r['transfer_history']) ? (r['transfer_history'] as string[]) : []),
          };
        });
        this.members.set(mapped);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load member slots.');
        this.loading.set(false);
      },
    });
  }

  protected readonly selectedGroup = signal<string>('All Groups');
  protected readonly searchQuery = signal<string>('');
  protected readonly groupFilters = computed(() => [
    'All Groups',
    ...new Set(this.members().map((m) => m.groupName)),
  ]);
  protected readonly filteredMembers = computed(() => {
    const g = this.selectedGroup();
    const q = this.searchQuery().trim().toLowerCase();
    return this.members().filter((m) => {
      const matchGroup = g === 'All Groups' || m.groupName === g;
      const matchQuery =
        !q ||
        m.memberName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.groupName.toLowerCase().includes(q);
      return matchGroup && matchQuery;
    });
  });

  protected readonly detailTarget = signal<MemberSlot | null>(null);
  protected readonly transferTarget = signal<MemberSlot | null>(null);
  protected newOwnerName = '';
  protected newOwnerPhone = '';

  protected getWhatsappUrl(m: MemberSlot): string {
    const cleanPhone = m.phone.replace(/\D/g, '');
    const msg =
      `BISI Summary - ${m.groupName}\n` +
      `Member: ${m.memberName} (Slot #${m.slotNo})\n` +
      `Paid Cycles: ${m.paidCycles}/${m.totalCycles}\n` +
      `Total Paid: Rs.${m.totalPaid.toLocaleString('en-IN')}\n` +
      `Pending: Rs.${m.pendingAmount.toLocaleString('en-IN')}\n` +
      `Last Paid: ${m.lastPaidDate}\n` +
      `Next Due: ${m.nextDueDate} (${m.daysUntilDue} days left)\n` +
      `Draw Status: ${m.drawStatus === 'WON' ? 'Won Cycle #' + m.wonCycle : 'Eligible'}`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  }

  protected openTransfer(member: MemberSlot): void {
    this.transferTarget.set(member);
    this.newOwnerName = '';
    this.newOwnerPhone = '';
  }

  protected confirmTransfer(): void {
    const target = this.transferTarget();
    if (!target || !this.newOwnerName.trim()) return;
    const newName = this.newOwnerName.trim();
    const newPhone = this.newOwnerPhone.trim() || target.phone;
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    this.api
      .post(`/slots/${target.id}/transfer`, {
        new_member_name: newName,
        new_phone: newPhone,
      })
      .subscribe({
        next: () => {
          this.members.update((list) =>
            list.map((m) =>
              m.id === target.id
                ? {
                    ...m,
                    memberName: newName,
                    phone: newPhone,
                    transferHistory: [
                      `Transferred from ${m.memberName} on ${today}`,
                      ...m.transferHistory,
                    ],
                  }
                : m
            )
          );
          this.transferTarget.set(null);
        },
        error: () => {
          this.error.set('Failed to transfer slot.');
        },
      });
  }
}
