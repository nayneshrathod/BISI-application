import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { ThemeService } from '../services/theme.service';
import { NotificationService } from '../services/notification.service';
import { I18nService, AppLang } from '../services/i18n.service';
import { PwaUpdateService } from '../services/pwa-update.service';
import { LoadingService } from '../services/loading.service';

type NavIcon =
  | 'dashboard'
  | 'groups'
  | 'cycles'
  | 'payments'
  | 'draws'
  | 'payouts'
  | 'members'
  | 'notifications'
  | 'reports';

interface NavItem {
  labelKey: string;
  path: string;
  icon: NavIcon;
  adminOnly?: boolean;
  mobilePrimary?: boolean;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading.isLoading()) {
      <div
        class="top-loading-bar"
        role="progressbar"
        aria-label="Loading"
        aria-busy="true"
      ></div>
    }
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
              <span class="w-5 h-5 shrink-0 flex items-center justify-center" aria-hidden="true">
                @switch (item.icon) {
                  @case ('dashboard') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
                  }
                  @case ('groups') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                  }
                  @case ('cycles') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                  }
                  @case ('payments') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
                  }
                  @case ('draws') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="m4.93 4.93 14.14 14.14"/><path d="m19.07 4.93-14.14 14.14"/></svg>
                  }
                  @case ('payouts') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
                  }
                  @case ('members') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 2v2"/><path d="M7 22v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/><path d="M8 2v2"/><circle cx="12" cy="11" r="3"/><rect x="3" y="4" width="18" height="18" rx="2"/></svg>
                  }
                  @case ('notifications') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                  }
                  @case ('reports') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                  }
                }
              </span>
              <span>{{ i18n.t(item.labelKey) }}</span>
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
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
            <span>{{ i18n.t('nav.signout') }}</span>
          </button>
          <div class="mt-2.5 px-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <a routerLink="/privacy-policy" class="hover:text-[var(--text-primary)] transition-colors">{{ i18n.t('nav.privacy') }}</a>
            <span aria-hidden="true">·</span>
            <a routerLink="/terms" class="hover:text-[var(--text-primary)] transition-colors">{{ i18n.t('nav.terms') }}</a>
            <span aria-hidden="true">·</span>
            <a routerLink="/contact" class="hover:text-[var(--text-primary)] transition-colors">{{ i18n.t('nav.contact') }}</a>
          </div>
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
            {{ i18n.t('topbar.welcome') }}, <span class="font-semibold text-[var(--text-primary)]">{{ auth.userName() }}</span>
          </div>

          <div class="flex items-center gap-1.5">
            <!-- EN / HI / MR Language Switcher -->
            <div class="hidden sm:inline-flex items-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-muted)] p-0.5 text-[11px] font-bold">
              @for (code of langs; track code) {
                <button
                  type="button"
                  (click)="i18n.setLang(code)"
                  class="px-2 py-1 rounded-lg transition-colors cursor-pointer"
                  [class]="i18n.lang() === code
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
                >
                  {{ code }}
                </button>
              }
            </div>

            <button
              type="button"
              class="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] transition-colors cursor-pointer"
              (click)="theme.toggle()"
              [attr.aria-label]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
            >
              @if (theme.isDark()) {
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
              } @else {
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
              }
            </button>

            <a
              routerLink="/notifications"
              class="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] transition-colors"
              aria-label="Notifications"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
              @if (notify.unreadCount() > 0) {
                <span class="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] leading-none font-bold flex items-center justify-center ring-2 ring-[var(--bg-surface)]">
                  {{ notify.unreadCount() > 99 ? '99+' : notify.unreadCount() }}
                </span>
              }
            </a>

            <button
              type="button"
              class="md:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-muted)] cursor-pointer"
              (click)="mobileMenuOpen.set(!mobileMenuOpen())"
              aria-label="Toggle menu"
            >
              @if (mobileMenuOpen()) {
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              } @else {
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
              }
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
                <span class="w-5 h-5 shrink-0 flex items-center justify-center" aria-hidden="true">
                  @switch (item.icon) {
                    @case ('dashboard') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
                    }
                    @case ('groups') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    }
                    @case ('cycles') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                    }
                    @case ('payments') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
                    }
                    @case ('draws') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="m4.93 4.93 14.14 14.14"/><path d="m19.07 4.93-14.14 14.14"/></svg>
                    }
                    @case ('payouts') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
                    }
                    @case ('members') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 2v2"/><path d="M7 22v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/><path d="M8 2v2"/><circle cx="12" cy="11" r="3"/><rect x="3" y="4" width="18" height="18" rx="2"/></svg>
                    }
                    @case ('notifications') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                    }
                    @case ('reports') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                    }
                  }
                </span>
                <span>{{ i18n.t(item.labelKey) }}</span>
              </a>
            }
            <button
              type="button"
              class="mt-2 btn-secondary text-rose-600 dark:text-rose-400"
              (click)="logout()"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
              <span>{{ i18n.t('nav.signout') }}</span>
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
            <span class="w-5 h-5 flex items-center justify-center" aria-hidden="true">
              @switch (item.icon) {
                @case ('dashboard') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
                }
                @case ('groups') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                }
                @case ('cycles') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                }
                @case ('payments') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
                }
                @case ('draws') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="m4.93 4.93 14.14 14.14"/><path d="m19.07 4.93-14.14 14.14"/></svg>
                }
                @case ('payouts') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
                }
                @case ('members') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 2v2"/><path d="M7 22v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/><path d="M8 2v2"/><circle cx="12" cy="11" r="3"/><rect x="3" y="4" width="18" height="18" rx="2"/></svg>
                }
                @case ('notifications') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                }
                @case ('reports') {
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                }
              }
            </span>
            <span>{{ i18n.t(item.labelKey) }}</span>
          </a>
        }
      </nav>
    </div>
  `,
  styles: `
    .top-loading-bar {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      z-index: 60;
      pointer-events: none;
      background: linear-gradient(90deg, #10b981, #06b6d4, #10b981);
      background-size: 200% 100%;
      animation: top-loading-shimmer 1.1s linear infinite;
    }

    @keyframes top-loading-shimmer {
      0% {
        background-position: 200% 0;
      }
      100% {
        background-position: -200% 0;
      }
    }
  `,
})
export class AppShellComponent {
  readonly auth = inject(AuthStore);
  readonly theme = inject(ThemeService);
  readonly notify = inject(NotificationService);
  readonly i18n = inject(I18nService);
  readonly langs: AppLang[] = ['EN', 'HI', 'MR'];
  readonly pwa = inject(PwaUpdateService);
  readonly loading = inject(LoadingService);
  private readonly router = inject(Router);

  readonly mobileMenuOpen = signal(false);

  private readonly navItems: NavItem[] = [
    { labelKey: 'nav.dashboard', path: '/dashboard', icon: 'dashboard', mobilePrimary: true },
    { labelKey: 'nav.groups', path: '/bisi-groups', icon: 'groups', mobilePrimary: true },
    { labelKey: 'nav.cycles', path: '/cycles', icon: 'cycles' },
    { labelKey: 'nav.payments', path: '/payments', icon: 'payments', mobilePrimary: true },
    { labelKey: 'nav.draws', path: '/lucky-draw', icon: 'draws', mobilePrimary: true },
    { labelKey: 'nav.payouts', path: '/payouts', icon: 'payouts' },
    { labelKey: 'nav.members', path: '/members', icon: 'members', adminOnly: true },
    { labelKey: 'nav.notifications', path: '/notifications', icon: 'notifications' },
    { labelKey: 'nav.reports', path: '/reports', icon: 'reports', adminOnly: true },
  ];

  readonly visibleNavItems = computed(() =>
    this.navItems.filter((item) => !item.adminOnly || this.auth.isAdmin())
  );

  readonly mobileNavItems = computed(() =>
    this.visibleNavItems().filter((item) => item.mobilePrimary)
  );

  constructor() {
    this.notify.refreshUnreadCount();
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/auth/login']);
  }
}
