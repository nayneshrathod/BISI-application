import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-terms',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 w-full">
      <div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Terms &amp; Conditions</h1>
        <p class="text-sm text-[var(--text-secondary)]">Last updated: 25 December 2026</p>
      </div>
      <div class="card-surface p-6 space-y-5 text-sm text-[var(--text-secondary)] leading-relaxed">
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">1. Participation &amp; Installments</h2>
          <p>Every member owning one or more slots in a BISI group agrees to pay the fixed installment amount on or before the cycle due date for all cycles—including after winning a lucky draw.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">2. Lucky Draw Eligibility</h2>
          <p>Only active slots that have not yet won in the group are eligible for future lucky draws. Once a slot wins, it is permanently excluded from subsequent draws in that BISI group.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">3. Grace Period &amp; Late Fees</h2>
          <p>Installments paid after the due date plus the configured grace period may incur late fees as defined by the Organizer in the group rules.</p>
        </section>
        <section>
          <h2 class="text-base font-bold text-[var(--text-primary)] mb-1">4. Transparency &amp; Audit Trail</h2>
          <p>All payments, draws, payouts, and slot transfers are recorded with timestamps for complete group transparency.</p>
        </section>
      </div>
    </div>
  `,
})
export class TermsComponent {}
