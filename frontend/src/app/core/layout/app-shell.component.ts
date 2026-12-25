import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { ThemeService } from '../services/theme.service';
import { NotificationService } from '../services/notification.service';
import { PwaUpdateService } from '../services/pwa-update.service';

interface NavItem {
  label: string;
  path: string;
  icon: string;
  adminOnly?: boolean;
  mobilePrimary?: boolean;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen flex bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <!-- Desktop Sidebar -->
      <aside
        class="hidden md:flex md:flex-col md:w-64 shrink-0 border-r border-[var(--border-color)] bg-[var(--bg-surface)] sticky top-0 h-screen"
      >
        <div class="h-16 px-5 flex items-center gap-3 border-b border-[var(--border-color)]">
          <div class="w-9 h-9 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-extrabold text-lg">
            B
          </div>
          <div class="leading-tight">
            <div class="font-bold text-sm tracking-tight">BISI Manager</div>
            <div class="text-[11px] text-[var(--text-muted)]">Savings &amp; Lucky Draw</div>
          </div>
        </div>

        <nav class="flex-1 overflow-y-auto p-3 flex flex-col gap-1" aria-label="Main navigation">
          @for (item of visibleNavItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
              class="flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <span class="text-base w-5 text-center" aria-hidden="true">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="p-3 border-t border-[var(--border-color)]">
          <a
            routerLink="/profile"
            class="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[var(--bg-muted)] transition-colors cursor-pointer"
            title="View & edit profile"
          >
            <div class="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-bold shrink-0">
              {{ auth.userInitials() }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-sm font-semibold truncate">{{ auth.userName() }}</div>
              <div class="text-[11px] text-[var(--text-muted)] uppercase">{{ auth.role() }}</div>
            </div>
            <span class="text-xs text-[var(--text-muted)]">›</span>
          </a>
          <button
            type="button"
            class="w-full mt-1 btn-secondary text-rose-600 dark:text-rose-400"
            (click)="logout()"
          >
            <span>🚪</span>
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <!-- Offline Banner -->
        @if (pwa.isOffline()) {
          <div class="bg-amber-500 text-amber-950 text-xs font-semibold px-4 py-2 text-center">
            You are offline — displaying cached data. Changes will sync when reconnected.
          </div>
        }

        <!-- PWA Update Banner -->
        @if (pwa.updateAvailable()) {
          <div class="bg-[var(--accent)] text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-3">
            <span>A new version of BISI Manager is available.</span>
            <button
              type="button"
              class="min-h-[30px] px-3 rounded-lg bg-white/20 hover:bg-white/30 font-semibold cursor-pointer"
              (click)="pwa.applyUpdate()"
            >
              Update now
            </button>
          </div>
        }

        <!-- Topbar -->
        <header
          class="h-16 sticky top-0 z-30 bg-[var(--bg-surface)]/90 backdrop-blur border-b border-[var(--border-color)] px-4 md:px-6 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-2.5 md:hidden">
            <div class="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-extrabold text-sm">
              B
            </div>
            <span class="font-bold text-sm">BISI Manager</span>
          </div>

          <div class="hidden md:block text-xs text-[var(--text-muted)]">
            Welcome back, <span class="font-semibold text-[var(--text-primary)]">{{ auth.userName() }}</span>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] transition-colors cursor-pointer"
              (click)="theme.toggle()"
              [attr.aria-label]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
            >
              {{ theme.isDark() ? '☀️' : '🌙' }}
            </button>

            <a
              routerLink="/notifications"
              class="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] transition-colors"
              aria-label="Notifications"
            >
              <span>🔔</span>
              @if (notify.unreadCount() > 0) {
                <span class="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {{ notify.unreadCount() }}
                </span>
              }
            </a>

            <button
              type="button"
              class="md:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] cursor-pointer"
              (click)="mobileMenuOpen.set(!mobileMenuOpen())"
              aria-label="Toggle menu"
            >
              {{ mobileMenuOpen() ? '✕' : '☰' }}
            </button>
          </div>
        </header>

        <!-- Mobile Slide-down Menu -->
        @if (mobileMenuOpen()) {
          <div class="md:hidden bg-[var(--bg-surface)] border-b border-[var(--border-color)] p-3 flex flex-col gap-1 animate-fade-in">
            @for (item of visibleNavItems(); track item.path) {
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                class="flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm text-[var(--text-secondary)]"
                (click)="mobileMenuOpen.set(false)"
              >
                <span>{{ item.icon }}</span>
                <span>{{ item.label }}</span>
              </a>
            }
            <button
              type="button"
              class="mt-2 btn-secondary text-rose-600 dark:text-rose-400"
              (click)="logout()"
            >
              🚪 Sign out
            </button>
          </div>
        }

        <!-- Page Content -->
        <main class="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto animate-fade-in">
          <router-outlet />
        </main>
      </div>

      <!-- Mobile Bottom Navigation -->
      <nav
        class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur border-t border-[var(--border-color)] flex items-center justify-around px-1 pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        @for (item of mobileNavItems(); track item.path) {
          <a
            [routerLink]="item.path"
            routerLinkActive="text-[var(--accent)]"
            class="flex flex-col items-center justify-center min-h-[56px] min-w-[60px] px-2 text-[11px] font-medium text-[var(--text-muted)] gap-0.5"
          >
            <span class="text-lg leading-none">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>
    </div>
  `,
})
export class AppShellComponent {
  readonly auth = inject(AuthStore);
  readonly theme = inject(ThemeService);
  readonly notify = inject(NotificationService);
  readonly pwa = inject(PwaUpdateService);
  private readonly router = inject(Router);

  readonly mobileMenuOpen = signal(false);

  private readonly navItems: NavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: '📊', mobilePrimary: true },
    { label: 'BISI Groups', path: '/bisi-groups', icon: '👥', mobilePrimary: true },
    { label: 'Cycles', path: '/cycles', icon: '📅' },
    { label: 'Payments', path: '/payments', icon: '💳', mobilePrimary: true },
    { label: 'Lucky Draw', path: '/lucky-draw', icon: '🎡', mobilePrimary: true },
    { label: 'Payouts', path: '/payouts', icon: '💰' },
    { label: 'Members', path: '/members', icon: '📇', adminOnly: true },
    { label: 'Notifications', path: '/notifications', icon: '🔔' },
    { label: 'Reports', path: '/reports', icon: '📈', adminOnly: true },
    { label: 'My Profile', path: '/profile', icon: '👤' },
  ];

  readonly visibleNavItems = computed(() =>
    this.navItems.filter((item) => !item.adminOnly || this.auth.isAdmin())
  );

  readonly mobileNavItems = computed(() =>
    this.visibleNavItems().filter((item) => item.mobilePrimary)
  );

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/auth/login']);
  }
}
