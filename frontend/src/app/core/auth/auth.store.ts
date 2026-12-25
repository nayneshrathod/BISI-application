import { Injectable, computed, signal } from '@angular/core';
import { User, UserRole } from '../models/bisi.models';

const TOKEN_KEY = 'bisi_access_token';
const REFRESH_KEY = 'bisi_refresh_token';
const USER_KEY = 'bisi_current_user';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly _token = signal<string | null>(this.readStorage(TOKEN_KEY));
  private readonly _refreshToken = signal<string | null>(this.readStorage(REFRESH_KEY));
  private readonly _user = signal<User | null>(this.readUserStorage());

  readonly token = this._token.asReadonly();
  readonly refreshToken = this._refreshToken.asReadonly();
  readonly user = this._user.asReadonly();

  readonly isAuthenticated = computed(() => Boolean(this._token() && this._user()));
  readonly role = computed<UserRole | null>(() => this._user()?.role ?? null);
  readonly isAdmin = computed(() => this._user()?.role === 'ADMIN');
  readonly isMember = computed(() => this._user()?.role === 'MEMBER');
  readonly userName = computed(() => this._user()?.full_name ?? 'Guest');
  readonly userInitials = computed(() => {
    const name = this._user()?.full_name?.trim() ?? '';
    if (!name) return 'BM';
    const parts = name.split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  });

  setSession(token: string, user: User, refreshToken?: string): void {
    this._token.set(token);
    this._user.set(user);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (refreshToken) {
      this._refreshToken.set(refreshToken);
      localStorage.setItem(REFRESH_KEY, refreshToken);
    }
  }

  updateUser(user: User): void {
    this._user.set(user);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  logout(): void {
    this._token.set(null);
    this._refreshToken.set(null);
    this._user.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
  }

  hasRole(role: UserRole): boolean {
    return this._user()?.role === role;
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private readUserStorage(): User | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  }
}
