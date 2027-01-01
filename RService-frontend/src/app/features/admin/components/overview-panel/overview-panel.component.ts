import { DatePipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminParentLinkRecord } from '../../../../core/models/admin.model';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ConfirmModalComponent } from '../../../../shared/components/confirm-modal/confirm-modal.component';
import { TripleConfirmModalComponent } from '../../../../shared/components/triple-confirm-modal/triple-confirm-modal.component';
import { AdminFleetMapComponent } from '../fleet-map/fleet-map.component';
import { AdminOverviewChartsComponent } from '../overview-charts/overview-charts.component';
import { AdminSafetyOverviewChartsComponent } from '../safety/safety-overview-charts.component';

export type AdminSectionTab =
  | 'overview'
  | 'safety'
  | 'users'
  | 'fleet'
  | 'route-lab'
  | 'rides'
  | 'links'
  | 'feedback'
  | 'audit';

@Component({
  selector: 'app-admin-overview-panel',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ConfirmModalComponent,
    TripleConfirmModalComponent,
    AdminFleetMapComponent,
    AdminOverviewChartsComponent,
    AdminSafetyOverviewChartsComponent,
  ],
  templateUrl: './overview-panel.component.html',
  styleUrl: './overview-panel.component.scss',
})
export class AdminOverviewPanelComponent {
  readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly navigateTab = output<AdminSectionTab>();
  readonly focusedDriverId = signal<string | null>(null);
  readonly approveLinkTarget = signal<AdminParentLinkRecord | null>(null);
  readonly rejectLinkTarget = signal<AdminParentLinkRecord | null>(null);

  readonly approveImpacts = [
    'Grants this guardian real-time GPS visibility for the linked student.',
    'Exposes Pick Up, Drop Off, and Absence events along with assigned shuttle details.',
    'Authorization is logged permanently in the governance audit trail.',
  ];

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly students = computed(() =>
    this.admin.users().filter((u) => u.role === 'student'),
  );

  readonly unassignedStudents = computed(() =>
    this.students().filter((s) => !s.driverId),
  );

  readonly pendingLinks = computed(() =>
    this.admin.parentLinks().filter((l) => l.status === 'pending'),
  );

  readonly recentRides = computed(() => this.admin.rideEvents().slice(0, 6));

  readonly totalFleetSeats = computed(() =>
    this.drivers().reduce((acc, d) => acc + (d.maxStudents ?? 7), 0),
  );

  readonly utilizationPct = computed(() => {
    const seats = this.totalFleetSeats();
    if (!seats) return 0;
    return Math.min(100, Math.round((this.admin.stats().assignedStudents / seats) * 100));
  });

  driverStudentCount(driverId: string): number {
    return this.students().filter((s) => s.driverId === driverId).length;
  }

  driverPct(driverId: string, maxStudents?: number | null): number {
    const cap = maxStudents || 7;
    return Math.min(100, Math.round((this.driverStudentCount(driverId) / cap) * 100));
  }

  async respondLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    try {
      await this.admin.respondParentLink(linkId, decision);
      this.approveLinkTarget.set(null);
      this.rejectLinkTarget.set(null);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to update link', 'error');
    }
  }

  async assignStudent(studentId: string, driverId: string): Promise<void> {
    if (!driverId) return;
    try {
      await this.admin.assignStudent(studentId, driverId);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Assignment failed', 'error');
    }
  }
}
