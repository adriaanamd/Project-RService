import { TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ParentLinkView } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal/confirm-modal.component';
import { PrivacyConsentModalComponent } from '../../shared/components/privacy-consent-modal/privacy-consent-modal.component';
import { TripleConfirmModalComponent } from '../../shared/components/triple-confirm-modal/triple-confirm-modal.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    TitleCasePipe,
    FormsModule,
    PrivacyConsentModalComponent,
    ConfirmModalComponent,
    TripleConfirmModalComponent,
  ],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  readonly auth = inject(AuthService);
  readonly locationService = inject(LocationService);
  private readonly toast = inject(ToastService);

  readonly showPasswordModal = signal(false);
  readonly showPasswordConfirm = signal(false);
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly showLogoutConfirm = signal(false);
  readonly showDeleteConfirm = signal(false);
  readonly approveLinkTarget = signal<ParentLinkView | null>(null);
  readonly rejectLinkTarget = signal<ParentLinkView | null>(null);
  readonly showLegalModal = signal(false);

  readonly deleteImpacts = [
    'Your login credentials and RService user profile will be permanently deleted.',
    'All linked guardian monitoring connections and active GPS tracking rows will be wiped.',
    'Your consent records and active shuttle membership cannot be restored once removed.',
  ];

  readonly approveTrackingImpacts = [
    'Parent account will view your live GPS coordinates on the RService map whenever sharing is enabled.',
    'Pick Up, Drop Off, and Not Riding alerts will be visible in the linked parent timeline.',
    'Guardian access remains active until revoked by you or a school transport coordinator.',
  ];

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

  requestPasswordChange(): void {
    if (this.newPassword().length < 6) {
      this.toast.show('Password must be at least 6 characters', 'error');
      return;
    }
    if (this.newPassword() !== this.confirmPassword()) {
      this.toast.show('Passwords do not match', 'error');
      return;
    }
    this.showPasswordConfirm.set(true);
  }

  async submitPasswordChange(): Promise<void> {
    this.showPasswordConfirm.set(false);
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
    this.approveLinkTarget.set(null);
    this.rejectLinkTarget.set(null);
    this.toast.show(`Parent link ${decision}`, 'info');
  }

  async logout(): Promise<void> {
    this.showLogoutConfirm.set(false);
    await this.auth.signOut();
  }

  async confirmDeleteAccount(): Promise<void> {
    this.showDeleteConfirm.set(false);
    await this.auth.deleteAccount();
    this.toast.show('Account deleted', 'info');
  }
}
