import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';

type LangCode = 'EN' | 'HI' | 'MR';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
}

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
            {{ isAdmin() ? 'Notifications & WhatsApp Templates' : 'My Notifications' }}
          </h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            {{ isAdmin()
              ? 'Zero-cost Marathi, Hindi, and English reminder templates with instant share & copy.'
              : 'Stay updated with your payment confirmations, due reminders, and draw announcements.' }}
          </p>
        </div>
        <button
          type="button"
          (click)="onlyUnread.set(!onlyUnread())"
          class="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {{ onlyUnread() ? 'Show All' : 'Filter Unread' }}
        </button>
      </div>

      <!-- Automated Scheduler Rules (Admin Only) -->
      @if (isAdmin()) {
        <section class="card-surface p-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">Automated Notification Scheduler</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Automatically alerts every member before due date and after due date + 2 extra grace days.
            </p>
          </div>
          <button
            type="button"
            (click)="runSchedulerNow()"
            class="btn-primary text-xs px-4"
          >
            {{ schedulerRan() ? '✓ Scheduler Triggered' : 'Run Scheduler Now' }}
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          @for (rule of schedulerRules(); track rule.id) {
            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2">
              <div class="flex items-start justify-between gap-2">
                <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ rule.label }}</p>
                <input
                  type="checkbox"
                  [checked]="rule.enabled"
                  (change)="toggleRule(rule.id)"
                  class="w-4 h-4 accent-teal-600 mt-0.5 cursor-pointer"
                />
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400">{{ rule.timing }}</p>
            </div>
          }
        </div>
        </section>
      }

      <div class="grid grid-cols-1 gap-6" [class.lg:grid-cols-2]="isAdmin()">
        <!-- Notification Center -->
        <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">Notification Center</h2>
          <div class="space-y-3">
            @for (n of filteredNotifications(); track n.id) {
              <div
                class="p-4 rounded-xl border transition-colors"
                [class]="n.unread
                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/70'"
              >
                <div class="flex items-start justify-between gap-2">
                  <p class="font-semibold text-slate-900 dark:text-white text-sm">{{ n.title }}</p>
                  <span class="text-xs text-slate-500 shrink-0">{{ n.time }}</span>
                </div>
                <p class="text-xs text-slate-600 dark:text-slate-300 mt-1">{{ n.body }}</p>
              </div>
            } @empty {
              <p class="text-sm text-slate-500 py-6 text-center">No unread notifications.</p>
            }
          </div>
        </section>

        <!-- WhatsApp Template Manager (Admin Only) -->
        @if (isAdmin()) {
          <section class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">WhatsApp Template Manager</h2>
            <div class="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              @for (lang of langs; track lang) {
                <button
                  type="button"
                  (click)="activeLang.set(lang)"
                  class="min-h-[34px] px-2.5 rounded-md text-xs font-semibold"
                  [class]="activeLang() === lang ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'"
                >
                  {{ lang }}
                </button>
              }
            </div>
          </div>

          <textarea
            rows="6"
            [ngModel]="currentTemplate()"
            (ngModelChange)="updateTemplate($event)"
            class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          ></textarea>

          <div class="flex gap-2 mt-4">
            <button
              type="button"
              (click)="copyTemplate()"
              class="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              {{ copied() ? 'Copied!' : 'Copy Message' }}
            </button>
            <a
              [href]="whatsappUrl()"
              target="_blank"
              rel="noopener"
              class="flex-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Open in WhatsApp
            </a>
          </div>
          </section>
        }
      </div>
    </div>
  `,
})
export class NotificationsComponent {
  private readonly authStore = inject(AuthStore);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly langs: LangCode[] = ['EN', 'HI', 'MR'];
  protected readonly activeLang = signal<LangCode>('EN');
  protected readonly onlyUnread = signal(false);
  protected readonly copied = signal(false);
  protected readonly schedulerRan = signal(false);

  protected readonly schedulerRules = signal([
    { id: 'pre-4', label: 'Pre-Due Reminder (4 Days)', timing: '4 days before cycle due date', enabled: true },
    { id: 'pre-2', label: 'Pre-Due Reminder (2 Days)', timing: '2 days before cycle due date', enabled: true },
    { id: 'grace-2', label: 'Grace + 2 Days Extra Alert', timing: 'Due date + 2 extra days (auto overdue alert)', enabled: true },
    { id: 'draw', label: 'Lucky Draw & Payout Alert', timing: 'Instant alert to all group members', enabled: true },
  ]);

  protected toggleRule(id: string): void {
    this.schedulerRules.update((rules) =>
      rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  }

  protected runSchedulerNow(): void {
    this.schedulerRan.set(true);
    this.notifications.update((list) => [
      {
        id: `n-${Date.now()}`,
        title: 'Scheduler Executed',
        body: 'Sent automatic pre-due & Due+2 grace reminders to pending members.',
        time: 'Just now',
        unread: true,
      },
      ...list,
    ]);
    setTimeout(() => this.schedulerRan.set(false), 2500);
  }

  protected readonly notifications = signal<NotificationItem[]>([
    { id: 'n-1', title: 'Payment Received', body: 'Sneha Patil paid ₹10,000 via UPI for Cycle #6 | Collected: 10/12', time: '12m ago', unread: true },
    { id: 'n-2', title: 'Overdue Alert', body: 'Rohan Shinde (Slot #8) has exceeded the 3-day grace period.', time: '2h ago', unread: true },
    { id: 'n-3', title: '4-Day Pre-Due Reminder Sent', body: 'Queued WhatsApp reminders for 12 active members.', time: '1d ago', unread: false },
  ]);

  protected readonly templates = signal<Record<LangCode, string>>({
    EN: 'Hello {{name}}, friendly reminder that your BISI installment of ₹{{amount}} for Cycle #{{cycle}} is due on {{dueDate}}. Thank you!',
    HI: 'नमस्ते {{name}}, आपकी BISI किस्त ₹{{amount}} (साइकिल #{{cycle}}) की अंतिम तिथि {{dueDate}} है। कृपया समय पर भुगतान करें। धन्यवाद!',
    MR: 'नमस्कार {{name}}, आपला BISI हप्ता ₹{{amount}} (हप्ता #{{cycle}}) भरण्याची शेवटची तारीख {{dueDate}} आहे. कृपया वेळेवर जमा करा. धन्यवाद!',
  });

  protected readonly filteredNotifications = computed(() =>
    this.onlyUnread() ? this.notifications().filter((n) => n.unread) : this.notifications()
  );

  protected readonly currentTemplate = computed(() => this.templates()[this.activeLang()]);

  protected readonly whatsappUrl = computed(() =>
    `https://wa.me/?text=${encodeURIComponent(this.currentTemplate())}`
  );

  protected updateTemplate(val: string): void {
    const lang = this.activeLang();
    this.templates.update((t) => ({ ...t, [lang]: val }));
  }

  protected copyTemplate(): void {
    void navigator.clipboard?.writeText(this.currentTemplate());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }
}
