import { TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { ToastService } from '../../core/services/toast.service';
import { PrivacyConsentModalComponent } from '../../shared/components/privacy-consent-modal/privacy-consent-modal.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [TitleCasePipe, FormsModule, PrivacyConsentModalComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  readonly auth = inject(AuthService);
  readonly locationService = inject(LocationService);
  private readonly toast = inject(ToastService);

  readonly showPasswordModal = signal(false);
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly showDeleteConfirm = signal(false);
  readonly showLegalModal = signal(false);

  readonly userCodeDisplay = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return '';
    if (user.role === 'student') return this.auth.studentDetails()?.userCode ?? user.id;
    return user.id;
  });

  readonly serviceCodeDisplay = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return '';
    if (user.role === 'driver') return this.auth.driverDetails()?.serviceCode ?? '';
    if (user.role === 'student') return this.auth.assignedDriver()?.serviceCode ?? 'Not assigned';
    return '';
  });

  async copyCode(label: string, value: string): Promise<void> {
    if (!value || value === 'Not assigned') return;
    try {
      await navigator.clipboard.writeText(value);
      this.toast.show(`${label} copied: ${value}`, 'success');
    } catch {
      this.toast.show(`${label}: ${value}`, 'info');
    }
  }

  async submitPasswordChange(): Promise<void> {
    if (this.newPassword().length < 6) {
      this.toast.show('Password must be at least 6 characters', 'error');
      return;
    }
    if (this.newPassword() !== this.confirmPassword()) {
      this.toast.show('Passwords do not match', 'error');
      return;
    }
    await this.auth.changePassword(this.newPassword());
    this.newPassword.set('');
    this.confirmPassword.set('');
    this.showPasswordModal.set(false);
    this.toast.show('Password updated successfully', 'success');
  }

  async toggleLocation(enabled: boolean): Promise<void> {
    await this.locationService.toggleSharing(enabled);
  }

  async respondLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    await this.auth.respondParentLink(linkId, decision);
    this.toast.show(`Parent link ${decision}`, 'info');
  }

  async logout(): Promise<void> {
    await this.auth.signOut();
  }

  async confirmDeleteAccount(): Promise<void> {
    this.showDeleteConfirm.set(false);
    await this.auth.deleteAccount();
    this.toast.show('Account deleted', 'info');
  }
}
