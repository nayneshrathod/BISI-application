import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth.store';
import { User } from '../../../core/models/bisi.models';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
        <div class="text-center mb-6">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-600 text-white text-2xl font-bold shadow-lg mb-3">
            ₹
          </div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">BISI Manager</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Transparent chit fund &amp; savings circle management
          </p>
        </div>

        <!-- Demo credentials toggle -->
        <div class="mb-5 p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Quick Demo Login
            </span>
            <span class="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
              {{ demoRole() === 'ADMIN' ? 'Admin Mode' : 'Member Mode' }}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              (click)="applyDemo('ADMIN')"
              class="min-h-[44px] rounded-lg text-sm font-medium transition-colors border"
              [class]="demoRole() === 'ADMIN'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'"
            >
              Admin Demo
            </button>
            <button
              type="button"
              (click)="applyDemo('MEMBER')"
              class="min-h-[44px] rounded-lg text-sm font-medium transition-colors border"
              [class]="demoRole() === 'MEMBER'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'"
            >
              Member Demo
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
              Username, Phone or Email
            </label>
            <input
              id="identifier"
              name="identifier"
              type="text"
              [(ngModel)]="identifier"
              required
              placeholder="admin / nano / phone / email"
              class="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                class="w-full min-h-[44px] pl-3.5 pr-16 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                (click)="showPassword.set(!showPassword())"
                class="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] px-2 text-xs font-medium text-indigo-600 dark:text-indigo-400"
              >
                {{ showPassword() ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <button
            type="submit"
            [disabled]="loading()"
            class="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-base transition-colors shadow-md"
          >
            @if (loading()) {
              Signing in...
            } @else {
              Sign In
            }
          </button>
        </form>

        <p class="text-xs text-center text-slate-500 dark:text-slate-400 mt-6">
          Secure JWT session • Offline PWA ready
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly router = inject(Router);
  private readonly authStore = inject(AuthStore);

  protected identifier = 'admin';
  protected password = 'admin';
  protected readonly demoRole = signal<'ADMIN' | 'MEMBER'>('ADMIN');
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected applyDemo(role: 'ADMIN' | 'MEMBER'): void {
    this.demoRole.set(role);
    this.errorMessage.set('');
    if (role === 'ADMIN') {
      this.identifier = 'admin';
      this.password = 'admin';
    } else {
      this.identifier = 'nano';
      this.password = 'nano';
    }
  }

  protected onSubmit(): void {
    const id = this.identifier.trim().toLowerCase();
    const pwd = this.password.trim();
    if (!id || !pwd) {
      this.errorMessage.set('Please enter your username/phone/email and password.');
      return;
    }

    let user: User | null = null;
    if ((id === 'admin' || id === 'admin@bisi.app' || id === '9876543210') && (pwd === 'admin' || pwd === 'Password@123')) {
      user = {
        id: 'u-admin-1',
        full_name: 'Admin Organizer',
        role: 'ADMIN',
        phone: '9876543210',
        email: 'admin@bisi.app',
        is_active: true,
        preferred_language: 'EN',
        created_at: new Date().toISOString(),
      };
    } else if ((id === 'nano' || id === 'nano@bisi.app' || id === '9876543211') && (pwd === 'nano' || pwd === 'Member@123')) {
      user = {
        id: 'u-member-1',
        full_name: 'Nano Member',
        role: 'MEMBER',
        phone: '9876543211',
        email: 'nano@bisi.app',
        is_active: true,
        preferred_language: 'EN',
        created_at: new Date().toISOString(),
      };
    }

    if (!user) {
      this.errorMessage.set('Invalid credentials. Use admin/admin or nano/nano.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');
    this.authStore.setSession(`demo-jwt-${user.role.toLowerCase()}`, user);

    setTimeout(() => {
      this.loading.set(false);
      void this.router.navigate(['/dashboard']);
    }, 200);
  }
}
