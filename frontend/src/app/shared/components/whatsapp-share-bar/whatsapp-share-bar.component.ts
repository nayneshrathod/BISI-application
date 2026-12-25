import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NotificationService } from '../../../core/services/notification.service';
import { buildWhatsAppShareUrl } from '../../../utils/whatsapp-formatter.util';

@Component({
  selector: 'app-whatsapp-share-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <a
        [href]="shareUrl()"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
      >
        <span>📲</span>
        <span>{{ label() }}</span>
      </a>
      <button
        type="button"
        class="btn-secondary"
        (click)="copyMessage()"
      >
        <span>{{ copied() ? '✓' : '📋' }}</span>
        <span>{{ copied() ? 'Copied' : 'Copy Text' }}</span>
      </button>
    </div>
  `,
})
export class WhatsappShareBarComponent {
  private readonly notify = inject(NotificationService);

  readonly message = input.required<string>();
  readonly phone = input<string>('');
  readonly label = input<string>('Share on WhatsApp');
  readonly copied = signal(false);

  shareUrl(): string {
    return buildWhatsAppShareUrl(this.message(), this.phone() || undefined);
  }

  async copyMessage(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.message());
      this.copied.set(true);
      this.notify.success('Copied to clipboard', 'Ready to paste in WhatsApp group.');
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.notify.error('Copy failed', 'Please copy the message manually.');
    }
  }
}
