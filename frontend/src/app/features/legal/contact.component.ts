import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 w-full">
      <div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Contact Us</h1>
        <p class="text-sm text-[var(--text-secondary)]">Need help with your BISI group, payments, or account? Reach out anytime.</p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="card-surface p-6 space-y-4">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Support Details</h2>
          <div class="space-y-3 text-sm text-[var(--text-secondary)]">
            <p><strong class="text-[var(--text-primary)]">Platform:</strong> BISI Manager</p>
            <p><strong class="text-[var(--text-primary)]">Email:</strong> support&#64;bisimanager.in</p>
            <p><strong class="text-[var(--text-primary)]">Hours:</strong> Mon – Sat, 9:00 AM – 7:00 PM IST</p>
          </div>
        </div>
        <div class="card-surface p-6">
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-4">Send a Message</h2>
          @if (sent()) {
            <div class="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm">
              Thank you! Your message has been noted. We'll get back to you shortly.
            </div>
          } @else {
            <form (ngSubmit)="submit()" class="space-y-3">
              <input [(ngModel)]="name" name="name" required placeholder="Your Name" class="input-field" />
              <input [(ngModel)]="phone" name="phone" required placeholder="Phone / WhatsApp Number" class="input-field" />
              <textarea [(ngModel)]="message" name="message" required rows="3" placeholder="How can we help?" class="input-field"></textarea>
              <button type="submit" class="btn-primary w-full">Send Message</button>
            </form>
          }
        </div>
      </div>
    </div>
  `,
})
export class ContactComponent {
  protected name = '';
  protected phone = '';
  protected message = '';
  protected readonly sent = signal(false);

  protected submit(): void {
    if (!this.name.trim() || !this.phone.trim() || !this.message.trim()) return;
    this.sent.set(true);
  }
}
