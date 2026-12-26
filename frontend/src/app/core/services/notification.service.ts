import { Injectable, inject, signal } from '@angular/core';
import { ToastMessage } from '../models/bisi.models';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  private readonly _toasts = signal<ToastMessage[]>([]);
  private readonly _unreadCount = signal<number>(0);

  readonly toasts = this._toasts.asReadonly();
  readonly unreadCount = this._unreadCount.asReadonly();

  refreshUnreadCount(): void {
    this.api.get<Array<Record<string, unknown>>>('/notifications').subscribe({
      next: (rows) => {
        const list = Array.isArray(rows) ? rows : [];
        const unread = list.filter((n) => !n['is_read'] && !n['read']).length;
        this._unreadCount.set(unread);
      },
      error: () => this._unreadCount.set(0),
    });
  }

  show(type: ToastMessage['type'], title: string, message?: string, durationMs = 4000): void {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const toast: ToastMessage = { id, type, title, message, durationMs };
    this._toasts.update((list) => [...list, toast]);

    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(title: string, message?: string): void {
    this.show('success', title, message);
  }

  error(title: string, message?: string): void {
    this.show('error', title, message, 5500);
  }

  warning(title: string, message?: string): void {
    this.show('warning', title, message, 4500);
  }

  info(title: string, message?: string): void {
    this.show('info', title, message);
  }

  dismiss(id: string): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }

  setUnreadCount(count: number): void {
    this._unreadCount.set(Math.max(0, count));
  }

  decrementUnread(): void {
    this._unreadCount.update((c) => Math.max(0, c - 1));
  }
}
