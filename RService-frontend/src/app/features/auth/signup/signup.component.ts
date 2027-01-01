import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PublicSignupRole } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { GoogleComingSoonBtnComponent } from '../../../shared/components/google-coming-soon-btn/google-coming-soon-btn.component';
import {
  LegalTab,
  PrivacyConsentModalComponent,
} from '../../../shared/components/privacy-consent-modal/privacy-consent-modal.component';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    GoogleComingSoonBtnComponent,
    PrivacyConsentModalComponent,
  ],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.scss',
})
export class SignupComponent {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly role = signal<PublicSignupRole>('student');
  readonly email = signal('');
  readonly fullName = signal('');
  readonly password = signal('');
  readonly gradeSection = signal('');
  readonly serviceCode = signal('');
  readonly studentUserCode = signal('');
  readonly isMinor = signal(true);
  readonly guardianName = signal('');
  readonly consentAccepted = signal(false);
  readonly showLegalModal = signal(false);
  readonly legalTab = signal<LegalTab>('terms');
  readonly errorText = signal('');

  openLegal(tab: LegalTab): void {
    this.legalTab.set(tab);
    this.showLegalModal.set(true);
  }

  get loading(): boolean {
    return this.auth.loading();
  }

  async submit(): Promise<void> {
    this.errorText.set('');
    if (!this.email().trim() || !this.fullName().trim() || !this.password()) {
      this.errorText.set('Please fill in Email, Full Name, and Password.');
      return;
    }
    if (!this.consentAccepted()) {
      this.errorText.set('Please accept the Terms & Conditions and Data Privacy Notice.');
      return;
    }

    try {
      await this.auth.signUp({
        role: this.role(),
        email: this.email(),
        fullName: this.fullName(),
        password: this.password(),
        gradeSection: this.role() === 'student' ? this.gradeSection() : undefined,
        serviceCode: this.role() === 'student' ? this.serviceCode() : undefined,
        studentUserCode: this.role() === 'parent' ? this.studentUserCode() : undefined,
        isMinor: this.role() === 'student' ? this.isMinor() : false,
        guardianName: this.role() === 'student' && this.isMinor() ? this.guardianName() : undefined,
      });
      this.toast.show('Welcome to RService!', 'success');
      await this.router.navigateByUrl('/app/map');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to register account';
      this.errorText.set(msg);
    }
  }
}
