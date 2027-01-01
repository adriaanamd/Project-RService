import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  AdminConsentRecord,
  AdminFeedbackRecord,
  AdminParentLinkRecord,
  AdminStats,
  AdminUpdateUserInput,
  AdminUserRecord,
  AuditLogEntry,
} from '../models/admin.model';
import { LiveLocation } from '../models/location.model';
import { RideEvent } from '../models/ride.model';
import { UserRole } from '../models/user.model';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { LocationService } from './location.service';
import { ToastService } from './toast.service';

interface AdminDashboardResponse {
  stats: AdminStats;
  users: AdminUserRecord[];
  parentLinks: AdminParentLinkRecord[];
  rideEvents: RideEvent[];
  feedbackList: AdminFeedbackRecord[];
  consents: AdminConsentRecord[];
  auditLogs: AuditLogEntry[];
  fleetLocations: LiveLocation[];
}

const EMPTY_STATS: AdminStats = {
  totalUsers: 0,
  students: 0,
  drivers: 0,
  parents: 0,
  assignedStudents: 0,
  activeDriversSharing: 0,
  rideEventsToday: 0,
  pendingParentLinks: 0,
};

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly locations = inject(LocationService);
  private readonly api = inject(ApiClientService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly lastSyncedAt = signal<string | null>(new Date().toISOString());

  private readonly remoteStats = signal<AdminStats>(EMPTY_STATS);
  private readonly remoteUsers = signal<AdminUserRecord[]>([]);
  private readonly remoteParentLinks = signal<AdminParentLinkRecord[]>([]);
  private readonly remoteRideEvents = signal<RideEvent[]>([]);
  private readonly remoteFeedback = signal<AdminFeedbackRecord[]>([]);
  private readonly remoteConsents = signal<AdminConsentRecord[]>([]);
  private readonly remoteAuditLogs = signal<AuditLogEntry[]>([]);
  private readonly remoteFleetLocations = signal<LiveLocation[]>([]);

  readonly stats = computed<AdminStats>(() =>
    this.api.isConfigured() ? this.remoteStats() : this.demo.getAdminStats(),
  );

  readonly users = computed<AdminUserRecord[]>(() =>
    this.api.isConfigured() ? this.remoteUsers() : this.demo.getAdminUsers(),
  );

  readonly parentLinks = computed<AdminParentLinkRecord[]>(() =>
    this.api.isConfigured() ? this.remoteParentLinks() : this.demo.adminGetParentLinks(),
  );

  readonly rideEvents = computed<RideEvent[]>(() =>
    this.api.isConfigured() ? this.remoteRideEvents() : this.demo.adminGetRideEvents(),
  );

  readonly feedbackList = computed<AdminFeedbackRecord[]>(() =>
    this.api.isConfigured() ? this.remoteFeedback() : this.demo.adminGetFeedback(),
  );

  readonly consents = computed<AdminConsentRecord[]>(() =>
    this.api.isConfigured() ? this.remoteConsents() : this.demo.adminGetConsents(),
  );

  readonly auditLogs = computed<AuditLogEntry[]>(() =>
    this.api.isConfigured() ? this.remoteAuditLogs() : this.demo.getAuditLogs(),
  );

  readonly fleetLocations = computed<LiveLocation[]>(() => {
    if (this.api.isConfigured()) {
      return this.remoteFleetLocations().length > 0
        ? this.remoteFleetLocations()
        : this.locations.visibleLocations();
    }
    const admin = this.demo.getCurrentUser();
    return admin ? this.demo.getVisibleLocations(admin.id) : [];
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user?.role === 'admin' && this.api.isConfigured()) {
        void this.refreshRemoteAdmin();
      } else if (!user && this.api.isConfigured()) {
        this.remoteStats.set(EMPTY_STATS);
        this.remoteUsers.set([]);
        this.remoteParentLinks.set([]);
        this.remoteRideEvents.set([]);
        this.remoteFeedback.set([]);
        this.remoteConsents.set([]);
        this.remoteAuditLogs.set([]);
        this.remoteFleetLocations.set([]);
      }
    });
  }

  async refresh(): Promise<void> {
    if (this.api.isConfigured()) {
      await Promise.all([this.refreshRemoteAdmin(), this.locations.refreshRemoteLocations()]);
    } else {
      this.lastSyncedAt.set(new Date().toISOString());
    }
  }

  async refreshRemoteAdmin(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;

    this.loading.set(true);
    try {
      const res = await this.api.request<AdminDashboardResponse>('admin-dashboard');
      this.remoteStats.set(res.stats ?? EMPTY_STATS);
      this.remoteUsers.set(res.users ?? []);
      this.remoteParentLinks.set(res.parentLinks ?? []);
      this.remoteRideEvents.set(res.rideEvents ?? []);
      this.remoteFeedback.set(res.feedbackList ?? []);
      this.remoteConsents.set(res.consents ?? []);
      this.remoteAuditLogs.set(res.auditLogs ?? []);
      this.remoteFleetLocations.set(res.fleetLocations ?? []);
      this.lastSyncedAt.set(new Date().toISOString());
    } finally {
      this.loading.set(false);
    }
  }

  async createUser(input: {
    email: string;
    fullName: string;
    password: string;
    role: UserRole;
    gradeSection?: string;
    maxStudents?: number;
  }): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminCreateUser(input);
      this.toast.show(`Created ${input.role} account for ${input.fullName}`, 'success');
      return;
    }
    await this.api.request('admin-users', {
      method: 'POST',
      body: {
        email: input.email,
        full_name: input.fullName,
        password: input.password,
        role: input.role,
        grade_section: input.gradeSection,
        max_students: input.maxStudents,
      },
    });
    await this.refreshRemoteAdmin();
    this.toast.show(`Created ${input.role} account for ${input.fullName}`, 'success');
  }

  async updateUser(input: AdminUpdateUserInput): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminUpdateUser(input);
      this.toast.show('User profile updated', 'success');
      return;
    }
    await this.api.request('admin-users', {
      method: 'PATCH',
      body: {
        user_id: input.userId,
        full_name: input.fullName,
        phone: input.phone,
        grade_section: input.gradeSection,
        plate_number: input.plateNumber,
        body_number: input.bodyNumber,
      },
    });
    await this.refreshRemoteAdmin();
    this.toast.show('User profile updated', 'success');
  }

  async deleteUser(userId: string): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminDeleteUser(userId);
      this.toast.show('User account removed', 'info');
      return;
    }
    await this.api.request('admin-users', {
      method: 'DELETE',
      query: { user_id: userId },
    });
    await this.refreshRemoteAdmin();
    this.toast.show('User account removed', 'info');
  }

  async setDriverCapacity(driverId: string, maxStudents: number): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminSetCapacity(driverId, maxStudents);
      this.toast.show(`Updated capacity to ${maxStudents}`, 'success');
      return;
    }
    await this.api.request('admin-dashboard/capacity', {
      method: 'POST',
      body: { driverId, maxStudents },
    });
    await this.refreshRemoteAdmin();
    this.toast.show(`Updated capacity to ${maxStudents}`, 'success');
  }

  async assignStudent(studentId: string, driverId: string | null): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminAssignStudent(studentId, driverId);
      this.toast.show(driverId ? 'Student assigned to service' : 'Student unassigned', 'success');
      return;
    }
    await this.api.request('admin-dashboard/assign', {
      method: 'POST',
      body: { studentId, driverId },
    });
    await this.refreshRemoteAdmin();
    this.toast.show(driverId ? 'Student assigned to service' : 'Student unassigned', 'success');
  }

  async respondParentLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.adminRespondParentLink(linkId, decision);
      this.toast.show(
        decision === 'approved' ? 'Parent link approved' : 'Parent link rejected',
        decision === 'approved' ? 'success' : 'info',
      );
      return;
    }
    await this.api.request('admin-dashboard/parent-links', {
      method: 'POST',
      body: { linkId, decision },
    });
    await this.refreshRemoteAdmin();
    this.toast.show(
      decision === 'approved' ? 'Parent link approved' : 'Parent link rejected',
      decision === 'approved' ? 'success' : 'info',
    );
  }
}
