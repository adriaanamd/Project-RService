import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUpdateUserInput, AdminUserRecord } from '../../core/models/admin.model';
import { AdminService } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';
import { SafetyService } from '../../core/services/safety.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal/confirm-modal.component';
import { AdminAuditPanelComponent } from './components/audit-panel/audit-panel.component';
import { AdminFeedbackPanelComponent } from './components/feedback-panel/feedback-panel.component';
import { AdminFleetPanelComponent } from './components/fleet-panel/fleet-panel.component';
import { AdminRouteLabPanelComponent } from './components/route-lab/route-lab-panel.component';
import { AdminLinksPanelComponent } from './components/links-panel/links-panel.component';
import {
  AdminOverviewPanelComponent,
  AdminSectionTab,
} from './components/overview-panel/overview-panel.component';
import { AdminRidesPanelComponent } from './components/rides-panel/rides-panel.component';
import { AdminSafetyIncidentsPanelComponent } from './components/safety/safety-incidents-panel.component';
import { SosAlertBannerComponent } from './components/safety/sos-alert-banner.component';
import {
  AdminUserModalsComponent,
  CreateUserFormPayload,
} from './components/user-modals/user-modals.component';
import { AdminUsersPanelComponent } from './components/users-panel/users-panel.component';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ConfirmModalComponent,
    AdminOverviewPanelComponent,
    AdminUsersPanelComponent,
    AdminFleetPanelComponent,
    AdminRouteLabPanelComponent,
    AdminRidesPanelComponent,
    AdminSafetyIncidentsPanelComponent,
    SosAlertBannerComponent,
    AdminLinksPanelComponent,
    AdminFeedbackPanelComponent,
    AdminAuditPanelComponent,
    AdminUserModalsComponent,
  ],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
})
export class AdminComponent {
  readonly admin = inject(AdminService);
  readonly auth = inject(AuthService);
  readonly safety = inject(SafetyService);
  private readonly toast = inject(ToastService);

  readonly activeTab = signal<AdminSectionTab>('overview');
  readonly sidebarOpen = signal(false);
  readonly globalSearch = signal('');
  readonly modalBusy = signal(false);

  // Modal state
  readonly showCreateModal = signal(false);
  readonly showLogoutConfirm = signal(false);
  readonly editTarget = signal<AdminUserRecord | null>(null);
  readonly deleteTarget = signal<AdminUserRecord | null>(null);

  readonly unassignedCount = computed(
    () => this.admin.stats().students - this.admin.stats().assignedStudents,
  );

  readonly activeSectionMeta = computed(() => {
    const titles: Record<AdminSectionTab, { title: string; subtitle: string }> = {
      overview: {
        title: 'Operations Overview',
        subtitle: 'Live fleet dispatch, occupancy gauges, and coordinator action queues',
      },
      safety: {
        title: 'Safety & Incident Tracking',
        subtitle: 'Platform-agnostic heuristic alerts, warning-only braking guardrails, and SOS command center',
      },
      users: {
        title: 'Users & Shuttle Roster',
        subtitle: 'Student, driver, parent, and coordinator account administration',
      },
      fleet: {
        title: 'Fleet & Capacity',
        subtitle: 'Interactive GPS map, vehicle plate registry, and seat caps',
      },
      'route-lab': {
        title: 'Dispatch & Routes',
        subtitle: 'Live fleet dispatch, student homes, pickup/drop-off zones, and road-network routing',
      },
      rides: {
        title: 'Ride Operations',
        subtitle: 'Pick Up, Drop Off, and Absence transmissions across all vehicles',
      },
      links: {
        title: 'Guardian Link Moderation',
        subtitle: 'Approve or reject parent-to-student monitoring requests',
      },
      feedback: {
        title: 'Service Feedback & Ratings',
        subtitle: 'Student ride evaluations and per-driver quality averages',
      },
      audit: {
        title: 'Audit Trail & Consents',
        subtitle: 'Governance ledger and R.A. 10173 Data Privacy compliance records',
      },
    };
    return titles[this.activeTab()];
  });

  selectTab(tab: AdminSectionTab): void {
    this.activeTab.set(tab);
    this.sidebarOpen.set(false);
  }

  onGlobalSearchChange(query: string): void {
    this.globalSearch.set(query);
    if (query.trim() && this.activeTab() === 'overview') {
      this.activeTab.set('users');
    }
  }

  async syncNow(): Promise<void> {
    await this.admin.refresh();
    this.toast.show('Dashboard synchronized', 'info');
  }

  async handleCreateUser(payload: CreateUserFormPayload): Promise<void> {
    this.modalBusy.set(true);
    try {
      await this.admin.createUser(payload);
      this.showCreateModal.set(false);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to create user', 'error');
    } finally {
      this.modalBusy.set(false);
    }
  }

  async handleUpdateUser(input: AdminUpdateUserInput): Promise<void> {
    this.modalBusy.set(true);
    try {
      await this.admin.updateUser(input);
      this.editTarget.set(null);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to update user', 'error');
    } finally {
      this.modalBusy.set(false);
    }
  }

  async handleDeleteUser(userId: string): Promise<void> {
    this.modalBusy.set(true);
    try {
      await this.admin.deleteUser(userId);
      this.deleteTarget.set(null);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to delete user', 'error');
    } finally {
      this.modalBusy.set(false);
    }
  }

  async confirmSignOut(): Promise<void> {
    this.showLogoutConfirm.set(false);
    await this.auth.signOut();
  }

  async acknowledgeSosFromBanner(incidentId: string): Promise<void> {
    await this.safety.transitionIncident(incidentId, 'acknowledged', 'Acknowledged from global SOS banner');
  }

  openSafetyFromBanner(): void {
    this.selectTab('safety');
  }
}
