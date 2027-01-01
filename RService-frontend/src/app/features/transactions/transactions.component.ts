import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { RideService } from '../../core/services/ride.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal/confirm-modal.component';
import { ServiceCapacityBadgeComponent } from '../../shared/components/service-capacity-badge/service-capacity-badge.component';
import { OnboardingSheetComponent } from './onboarding-sheet/onboarding-sheet.component';

@Component({
  selector: 'app-transactions',
  standalone: true,
  imports: [
    DatePipe,
    TitleCasePipe,
    FormsModule,
    RouterLink,
    OnboardingSheetComponent,
    ConfirmModalComponent,
    ServiceCapacityBadgeComponent,
  ],
  templateUrl: './transactions.component.html',
  styleUrl: './transactions.component.scss',
})
export class TransactionsComponent {
  readonly auth = inject(AuthService);
  readonly locationService = inject(LocationService);
  readonly rideService = inject(RideService);
  private readonly toast = inject(ToastService);

  readonly showOnboarding = signal(false);
  readonly showLeaveConfirm = signal(false);
  readonly showAbsentConfirm = signal(false);
  readonly joinCode = signal('');
  readonly linkStudentCode = signal('');
  readonly showVehicleModal = signal(false);
  readonly plateInput = signal('');
  readonly bodyInput = signal('');

  readonly isDriver = computed(() => this.auth.currentUser()?.role === 'driver');
  readonly isStudent = computed(() => this.auth.currentUser()?.role === 'student');
  readonly isParent = computed(() => this.auth.currentUser()?.role === 'parent');

  readonly infoTitle = computed(() => {
    if (this.isDriver()) return "Driver's Info";
    if (this.isParent()) return 'Linked Children';
    return "Driver's Info";
  });

  readonly cardHeading = computed(() => {
    if (this.isDriver()) return this.auth.currentUser()?.fullName ?? 'Driver';
    if (this.isStudent()) return this.auth.assignedDriver()?.fullName ?? 'No Assigned Service';
    return this.auth.currentUser()?.fullName ?? 'Parent';
  });

  async onToggleSharing(enabled: boolean): Promise<void> {
    await this.locationService.toggleSharing(enabled);
  }

  async joinService(): Promise<void> {
    if (!this.joinCode().trim()) return;
    try {
      await this.auth.joinService(this.joinCode());
      this.joinCode.set('');
      this.toast.show('Joined service successfully!', 'success');
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to join service', 'error');
    }
  }

  async leaveService(): Promise<void> {
    this.showLeaveConfirm.set(false);
    await this.auth.leaveService();
    this.toast.show('Left service. Ride history is preserved.', 'info');
  }

  async reportAbsentToday(): Promise<void> {
    this.showAbsentConfirm.set(false);
    const user = this.auth.currentUser();
    if (!user) return;
    await this.rideService.markEvent(user.id, 'absent', 'Reported not riding today');
  }

  async linkChild(): Promise<void> {
    if (!this.linkStudentCode().trim()) return;
    try {
      await this.auth.requestParentLink(this.linkStudentCode());
      this.linkStudentCode.set('');
      this.toast.show('Link request sent to student for approval.', 'success');
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to link child', 'error');
    }
  }

  openVehicleEditor(): void {
    const drv = this.auth.driverDetails();
    this.plateInput.set(drv?.plateNumber ?? '');
    this.bodyInput.set(drv?.bodyNumber ?? '');
    this.showVehicleModal.set(true);
  }

  async saveVehicle(): Promise<void> {
    await this.auth.updateDriverVehicle(this.plateInput().trim(), this.bodyInput().trim());
    this.showVehicleModal.set(false);
    this.toast.show('Vehicle details updated', 'success');
  }
}
