import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth.store';
import { ApiService } from '../../../core/services/api.service';
import { User } from '../../../core/models/bisi.models';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <div class="w-full max-w-md card-surface p-6 sm:p-8 shadow-xl">
        <div class="text-center mb-6">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[var(--accent)] text-white text-2xl font-bold shadow-lg mb-3">
            ₹
          </div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">BISI Manager</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Transparent chit fund &amp; savings circle management
          </p>
        </div>

        <div class="mb-5 p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Quick Fill Credentials
            </span>
            <span class="text-[11px] text-[var(--accent)] font-medium">
              {{ demoRole() === 'ADMIN' ? 'Admin Account' : 'Member Account' }}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              (click)="applyCredentials('ADMIN')"
              class="min-h-[44px] rounded-lg text-sm font-medium transition-colors border"
              [class]="demoRole() === 'ADMIN'
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'"
            >
              Admin
            </button>
            <button
              type="button"
              (click)="applyCredentials('MEMBER')"
              class="min-h-[44px] rounded-lg text-sm font-medium transition-colors border"
              [class]="demoRole() === 'MEMBER'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'"
            >
              Member
            </button>
          </div>
        </div>

        @if (errorMessage()) {
          <div class="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
            {{ errorMessage() }}
          </div>
        }

        <form (ngSubmit)="onSubmit()" class="space-y-4">
          <div>
            <label for="identifier" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email or Phone Number
            </label>
            <input
              id="identifier"
              name="identifier"
              type="text"
              [(ngModel)]="identifier"
              required
              placeholder="admin@bisi.in or 9820010001"
              class="input-field"
            />
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Password
            </label>
            <div class="relative">
              <input
                id="password"
                name="password"
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="password"
                required
                placeholder="Enter your password"
                class="input-field pr-16"
              />
              <button
                type="button"
                (click)="showPassword.set(!showPassword())"
                class="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] px-2 text-xs font-medium text-[var(--accent)]"
              >
                {{ showPassword() ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <button
            type="submit"
            [disabled]="loading()"
            class="w-full min-h-[48px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white font-semibold text-base transition-colors shadow-md"
          >
            {{ loading() ? 'Signing in...' : 'Sign In' }}
          </button>
        </form>

        <p class="text-xs text-center text-slate-500 dark:text-slate-400 mt-6">
          Authenticated directly against PostgreSQL &bull; JWT secured
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly router = inject(Router);
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);

  protected identifier = '';
  protected password = '';
  protected readonly demoRole = signal<'ADMIN' | 'MEMBER'>('ADMIN');
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected applyCredentials(role: 'ADMIN' | 'MEMBER'): void {
    this.demoRole.set(role);
    this.errorMessage.set('');
    if (role === 'ADMIN') {
      this.identifier = 'admin@bisi.in';
      this.password = 'admin';
    } else {
      this.identifier = 'nano@bisi.in';
      this.password = 'nano';
    }
  }

  protected onSubmit(): void {
    const id = this.identifier.trim();
    const pwd = this.password.trim();
    if (!id || !pwd) {
      this.errorMessage.set('Please enter your email/phone and password.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    this.api
      .post<{ access_token: string; refresh_token?: string; user: User }>('/auth/login', {
        identifier: id,
        password: pwd,
      })
      .subscribe({
        next: (res) => {
          this.authStore.setSession(res.access_token, res.user, res.refresh_token);
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
            void Notification.requestPermission().catch(() => {});
          }
          this.loading.set(false);
          void this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.loading.set(false);
          this.errorMessage.set(
            err?.error?.detail ?? 'Invalid credentials or backend unavailable. Please check your login.'
          );
        },
      });
  }
}
