import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 w-full">
      <div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Privacy Policy</h1>
        <p class="text-sm text-[var(--text-secondary)]">Last updated: 25 December 2026</p>
      </div>
      <div class="card-surface p-6 space-y-5 text-sm text-[var(--text-secondary)] leading-relaxed">
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">1. Information We Collect</h2>
          <p>We collect member contact details (name, phone number, email, WhatsApp number, address), BISI payment records, lucky draw history, payout breakdowns, and optional KYC details (Aadhaar, PAN, profile photo, digital signature) solely for managing your BISI groups transparently.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">2. How We Use Information</h2>
          <p>Your information is used to calculate installments, track cycle payments, conduct fair lucky draws, record payouts, send payment reminders, and generate financial/audit statements.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">3. Data Security &amp; Access Control</h2>
          <p>Passwords are securely hashed with bcrypt. Access is strictly role-based: Organizers (Admins) manage group records, while Members have read-only access to their own payments and group transparency data.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">4. Contact</h2>
          <p>For any privacy questions or data removal requests, please reach out to your BISI Organizer via the Contact Us page.</p>
        </section>
      </div>
    </div>
  `,
})
export class PrivacyPolicyComponent {}
