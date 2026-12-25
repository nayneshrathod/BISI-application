import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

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
            {{ schedulerStatus() || 'Run Scheduler Now' }}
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
export class NotificationsComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly langs: LangCode[] = ['EN', 'HI', 'MR'];
  protected readonly activeLang = signal<LangCode>('EN');
  protected readonly onlyUnread = signal(false);
  protected readonly copied = signal(false);
  protected readonly schedulerStatus = signal('');

  protected readonly schedulerRules = signal([
    { id: 'pre-4', label: 'Pre-Due Reminder (4 Days)', timing: '4 days before cycle due date', enabled: true },
    { id: 'pre-2', label: 'Pre-Due Reminder (2 Days)', timing: '2 days before cycle due date', enabled: true },
    { id: 'grace-2', label: 'Grace + 2 Days Extra Alert', timing: 'Due date + 2 extra days (auto overdue alert)', enabled: true },
    { id: 'draw', label: 'Lucky Draw & Payout Alert', timing: 'Instant alert to all group members', enabled: true },
  ]);

  ngOnInit(): void {
    this.loadNotifications();
    this.loadTemplates();
  }

  private loadNotifications(): void {
    this.api.get<NotificationItem[] | { items?: unknown[]; data?: unknown[]; notifications?: unknown[] }>('/notifications').subscribe({
      next: (res) => {
        const rawList = Array.isArray(res) ? res : (res?.items ?? res?.data ?? res?.notifications ?? []);
        this.notifications.set(
          rawList.map((item) => {
            const r = item as Record<string, unknown>;
            return {
              id: String(r['id'] ?? ''),
              title: String(r['title'] ?? 'Notification'),
              body: String(r['body'] ?? r['message'] ?? ''),
              time: String(r['time'] ?? r['created_at'] ?? ''),
              unread: Boolean(r['unread'] ?? !r['is_read']),
            };
          })
        );
      },
      error: () => {},
    });
  }

  private loadTemplates(): void {
    this.api.get<Record<string, unknown> | unknown[]>('/templates').subscribe({
      next: (res) => {
        if (Array.isArray(res)) {
          const nextTemplates: Record<LangCode, string> = { ...this.templates() };
          for (const item of res) {
            const r = item as Record<string, unknown>;
            const lang = String(r['lang'] ?? r['language'] ?? r['code'] ?? '').toUpperCase() as LangCode;
            if (lang === 'EN' || lang === 'HI' || lang === 'MR') {
              nextTemplates[lang] = String(r['body'] ?? r['template'] ?? r['content'] ?? nextTemplates[lang]);
            }
          }
          this.templates.set(nextTemplates);
        } else if (res && typeof res === 'object') {
          const r = res as Record<string, unknown>;
          const nextTemplates: Record<LangCode, string> = { ...this.templates() };
          for (const lang of this.langs) {
            if (typeof r[lang] === 'string') {
              nextTemplates[lang] = r[lang] as string;
            }
          }
          this.templates.set(nextTemplates);
        }
      },
      error: () => {},
    });
  }

  protected toggleRule(id: string): void {
    this.schedulerRules.update((rules) =>
      rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  }

  protected runSchedulerNow(): void {
    this.schedulerStatus.set('Running...');
    this.api.post<{ notifications_created?: number }>('/notifications/trigger', {}).subscribe({
      next: (res) => {
        const count = res?.notifications_created ?? 0;
        this.schedulerStatus.set(`✓ Sent (${count})`);
        this.loadNotifications();
        setTimeout(() => this.schedulerStatus.set(''), 3000);
      },
      error: () => {
        this.schedulerStatus.set('Failed');
        setTimeout(() => this.schedulerStatus.set(''), 2500);
      },
    });
  }

  protected readonly notifications = signal<NotificationItem[]>([]);

  protected readonly templates = signal<Record<LangCode, string>>({
    EN: '',
    HI: '',
    MR: '',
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
