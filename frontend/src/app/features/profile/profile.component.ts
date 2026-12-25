import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 p-4 sm:p-6 max-w-4xl mx-auto animate-fade-in">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white">My Profile &amp; KYC</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Update your contact details, KYC documents, self-declaration, and digital signature.
          </p>
        </div>
        <div class="flex items-center gap-2">
          @if (saved()) {
            <span class="px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              ✓ Profile Saved
            </span>
          }
          <button
            type="button"
            (click)="isEditing.set(!isEditing())"
            class="min-h-[42px] px-4 rounded-xl text-sm font-semibold transition-colors"
            [class]="isEditing()
              ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              : 'bg-[#059669] hover:bg-[#047857] text-white'"
          >
            {{ isEditing() ? 'Cancel Edit' : '✎ Edit Profile' }}
          </button>
        </div>
      </div>

      <form (ngSubmit)="saveProfile()" class="space-y-6">
        <!-- Photo & Identity -->
        <section class="card-surface p-5 space-y-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Personal Details</h2>

          <div class="flex items-center gap-4">
            <div class="w-16 h-16 rounded-2xl bg-teal-100 dark:bg-teal-900/40 text-[#047857] dark:text-teal-300 flex items-center justify-center text-xl font-bold overflow-hidden border border-teal-200 dark:border-teal-800">
              @if (photoPreview()) {
                <img [src]="photoPreview()" alt="Profile photo" class="w-full h-full object-cover" />
              } @else {
                {{ authStore.userInitials() }}
              }
            </div>
            <div>
              <label class="inline-flex items-center min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                Upload Photo
                <input type="file" accept="image/*" (change)="onPhotoSelected($event)" class="hidden" />
              </label>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">JPG/PNG, clear face photo</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">First Name *</label>
              <input [(ngModel)]="firstName" name="firstName" required [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="First name" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Last Name *</label>
              <input [(ngModel)]="lastName" name="lastName" required [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="Last name" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Calling Mobile No *</label>
              <input [(ngModel)]="callingPhone" name="callingPhone" required [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="+91 98765 43210" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">WhatsApp No *</label>
              <input [(ngModel)]="whatsappPhone" name="whatsappPhone" required [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="+91 98765 43210" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email</label>
              <input type="email" [(ngModel)]="email" name="email" [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="member@email.com" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Address *</label>
              <input [(ngModel)]="address" name="address" required [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="House / Street / City / Pincode" />
            </div>
          </div>
        </section>

        <!-- KYC Details -->
        <section class="card-surface p-5 space-y-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">KYC Documents</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Aadhaar Card Number *</label>
              <input [(ngModel)]="aadhaarNo" name="aadhaarNo" maxlength="14" [disabled]="!isEditing()" class="input-field disabled:opacity-70" placeholder="XXXX XXXX XXXX" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">PAN Card Number *</label>
              <input [(ngModel)]="panNo" name="panNo" maxlength="10" [disabled]="!isEditing()" class="input-field uppercase disabled:opacity-70" placeholder="ABCDE1234F" />
            </div>
          </div>
        </section>

        <!-- Self-Declaration & Digital Signature -->
        <section class="card-surface p-5 space-y-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Self-Declaration &amp; Signature</h2>
          <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            I hereby declare that all details provided above are true and correct. I agree to follow the BISI group rules,
            pay every cycle installment on or before the due date (including after winning a lucky draw), and accept late fee
            &amp; audit policies maintained by the Organizer.
          </div>

          <label class="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer">
            <input type="checkbox" [(ngModel)]="declarationAccepted" name="declarationAccepted" [disabled]="!isEditing()" class="w-4 h-4 accent-[#059669]" />
            I accept the Self-Declaration terms *
          </label>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Typed Digital Signature *</label>
              <input [(ngModel)]="signatureText" name="signatureText" [disabled]="!isEditing()" class="input-field italic font-serif text-base disabled:opacity-70" placeholder="Type full name as signature" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Or Upload Signature Image</label>
              <label class="flex items-center justify-center min-h-[44px] px-3 rounded-xl border border-dashed border-slate-400 dark:border-slate-600 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:border-teal-500">
                {{ signatureFileName() || 'Upload Signature (PNG/JPG)' }}
                <input type="file" accept="image/*" [disabled]="!isEditing()" (change)="onSignatureSelected($event)" class="hidden" />
              </label>
              @if (signaturePreview()) {
                <img [src]="signaturePreview()" alt="Digital signature" class="mt-2 h-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white object-contain px-2" />
              }
            </div>
          </div>
        </section>

        @if (isEditing()) {
          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="!declarationAccepted || !signatureText.trim()"
              class="btn-primary px-6 min-h-[48px]"
            >
              Save Profile &amp; KYC
            </button>
          </div>
        }
      </form>
    </div>
  `,
})
export class ProfileComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected firstName = (this.authStore.user()?.full_name ?? '').split(/\s+/)[0] ?? '';
  protected lastName = (this.authStore.user()?.full_name ?? '').split(/\s+/).slice(1).join(' ');
  protected callingPhone = this.authStore.user()?.phone ?? '';
  protected whatsappPhone = this.authStore.user()?.phone ?? '';
  protected email = this.authStore.user()?.email ?? '';
  protected address = '';
  protected aadhaarNo = '';
  protected panNo = '';
  protected declarationAccepted = false;
  protected signatureText = '';

  protected readonly photoPreview = signal<string | null>(null);
  protected readonly signaturePreview = signal<string | null>(null);
  protected readonly signatureFileName = signal<string>('');
  protected readonly isEditing = signal(false);
  protected readonly saved = signal(false);
  protected readonly saving = signal(false);

  ngOnInit(): void {
    this.api.get<Record<string, unknown>>('/auth/me').subscribe({
      next: (user) => {
        const fullName = String(user['full_name'] ?? '').trim();
        const parts = fullName.split(/\s+/);
        this.firstName = String(user['first_name'] ?? parts[0] ?? '');
        this.lastName = String(user['last_name'] ?? parts.slice(1).join(' ') ?? '');
        this.callingPhone = String(user['phone'] ?? user['calling_phone'] ?? '');
        this.whatsappPhone = String(user['whatsapp_phone'] ?? user['phone'] ?? '');
        this.email = String(user['email'] ?? '');
        this.address = String(user['address'] ?? '');
        this.aadhaarNo = String(user['aadhaar_no'] ?? '');
        this.panNo = String(user['pan_no'] ?? '');
        this.declarationAccepted = Boolean(user['declaration_accepted'] ?? false);
        this.signatureText = String(user['signature_text'] ?? '');
        if (user['avatar_url']) {
          this.photoPreview.set(String(user['avatar_url']));
        }
        if (user['signature_url']) {
          this.signaturePreview.set(String(user['signature_url']));
        }
        this.loadLocalKyc();
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadLocalKyc();
        this.cdr.markForCheck();
      },
    });
  }

  protected onPhotoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.photoPreview.set(reader.result as string);
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  protected onSignatureSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.signatureFileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      this.signaturePreview.set(reader.result as string);
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  protected saveProfile(): void {
    if (!this.declarationAccepted || !this.signatureText.trim()) return;
    this.saving.set(true);
    const fullName = `${this.firstName.trim()} ${this.lastName.trim()}`.trim();
    const payload = {
      full_name: fullName,
      first_name: this.firstName.trim(),
      last_name: this.lastName.trim(),
      phone: this.callingPhone.trim(),
      whatsapp_phone: this.whatsappPhone.trim(),
      email: this.email.trim(),
      address: this.address.trim(),
      aadhaar_no: this.aadhaarNo.trim(),
      pan_no: this.panNo.trim(),
      declaration_accepted: this.declarationAccepted,
      signature_text: this.signatureText.trim(),
      avatar_url: this.photoPreview(),
      signature_url: this.signaturePreview(),
    };
    this.api.patch<Record<string, unknown>>('/auth/me', payload).subscribe({
      next: () => {
        this.saveLocalKyc();
        const current = this.authStore.user();
        if (current) {
          this.authStore.updateUser({
            ...current,
            full_name: fullName,
            phone: this.callingPhone.trim(),
            email: this.email.trim(),
          });
        }
        this.saving.set(false);
        this.saved.set(true);
        this.isEditing.set(false);
        this.cdr.markForCheck();
        setTimeout(() => this.saved.set(false), 3000);
      },
      error: () => {
        this.saveLocalKyc();
        this.saving.set(false);
        this.cdr.markForCheck();
      },
    });
  }

  private kycKey(): string {
    return `bisi_profile_kyc_${this.authStore.user()?.id ?? 'default'}`;
  }

  private saveLocalKyc(): void {
    try {
      localStorage.setItem(
        this.kycKey(),
        JSON.stringify({
          firstName: this.firstName.trim(),
          lastName: this.lastName.trim(),
          callingPhone: this.callingPhone.trim(),
          whatsappPhone: this.whatsappPhone.trim(),
          email: this.email.trim(),
          address: this.address.trim(),
          aadhaarNo: this.aadhaarNo.trim(),
          panNo: this.panNo.trim(),
          declarationAccepted: this.declarationAccepted,
          signatureText: this.signatureText.trim(),
        })
      );
    } catch {
      // ignore storage errors
    }
  }

  private loadLocalKyc(): void {
    try {
      const raw = localStorage.getItem(this.kycKey());
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      if (d['firstName']) this.firstName = String(d['firstName']);
      if (d['lastName']) this.lastName = String(d['lastName']);
      if (d['callingPhone']) this.callingPhone = String(d['callingPhone']);
      if (d['whatsappPhone']) this.whatsappPhone = String(d['whatsappPhone']);
      if (d['email']) this.email = String(d['email']);
      if (d['address']) this.address = String(d['address']);
      if (d['aadhaarNo']) this.aadhaarNo = String(d['aadhaarNo']);
      if (d['panNo']) this.panNo = String(d['panNo']);
      if (typeof d['declarationAccepted'] === 'boolean') this.declarationAccepted = d['declarationAccepted'];
      if (d['signatureText']) this.signatureText = String(d['signatureText']);
    } catch {
      // ignore malformed storage
    }
  }
}
