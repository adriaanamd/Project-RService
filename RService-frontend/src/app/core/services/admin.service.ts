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
import { RideEvent, RideEventType } from '../models/ride.model';
import { ParentLinkStatus, UserRole } from '../models/user.model';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { LocationService } from './location.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly locations = inject(LocationService);
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly lastSyncedAt = signal<string | null>(new Date().toISOString());

  private readonly remoteStats = signal<AdminStats>({
    totalUsers: 0,
    students: 0,
    drivers: 0,
    parents: 0,
    assignedStudents: 0,
    activeDriversSharing: 0,
    rideEventsToday: 0,
    pendingParentLinks: 0,
  });
  private readonly remoteUsers = signal<AdminUserRecord[]>([]);
  private readonly remoteParentLinks = signal<AdminParentLinkRecord[]>([]);
  private readonly remoteRideEvents = signal<RideEvent[]>([]);
  private readonly remoteFeedback = signal<AdminFeedbackRecord[]>([]);
  private readonly remoteConsents = signal<AdminConsentRecord[]>([]);
  private readonly remoteAuditLogs = signal<AuditLogEntry[]>([]);

  readonly stats = computed<AdminStats>(() =>
    this.supabase.isConfigured() ? this.remoteStats() : this.demo.getAdminStats(),
  );

  readonly users = computed<AdminUserRecord[]>(() =>
    this.supabase.isConfigured() ? this.remoteUsers() : this.demo.getAdminUsers(),
  );

  readonly parentLinks = computed<AdminParentLinkRecord[]>(() =>
    this.supabase.isConfigured() ? this.remoteParentLinks() : this.demo.adminGetParentLinks(),
  );

  readonly rideEvents = computed<RideEvent[]>(() =>
    this.supabase.isConfigured() ? this.remoteRideEvents() : this.demo.adminGetRideEvents(),
  );

  readonly feedbackList = computed<AdminFeedbackRecord[]>(() =>
    this.supabase.isConfigured() ? this.remoteFeedback() : this.demo.adminGetFeedback(),
  );

  readonly consents = computed<AdminConsentRecord[]>(() =>
    this.supabase.isConfigured() ? this.remoteConsents() : this.demo.adminGetConsents(),
  );

  readonly auditLogs = computed<AuditLogEntry[]>(() =>
    this.supabase.isConfigured() ? this.remoteAuditLogs() : this.demo.getAuditLogs(),
  );

  readonly fleetLocations = computed<LiveLocation[]>(() => {
    if (this.supabase.isConfigured()) {
      return this.locations.visibleLocations();
    }
    const admin = this.demo.getCurrentUser();
    return admin ? this.demo.getVisibleLocations(admin.id) : [];
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user?.role === 'admin' && this.supabase.isConfigured()) {
        void this.refreshRemoteAdmin();
      }
    });
  }

  async refresh(): Promise<void> {
    if (this.supabase.isConfigured()) {
      await Promise.all([this.refreshRemoteAdmin(), this.locations.refreshRemoteLocations()]);
    } else {
      this.lastSyncedAt.set(new Date().toISOString());
    }
  }

  async refreshRemoteAdmin(): Promise<void> {
    const client = this.supabase.client;
    if (!client) return;

    this.loading.set(true);
    try {
      const [
        { data: statsData },
        { data: usersData },
        { data: linksData },
        { data: ridesData },
        { data: fbData },
        { data: consentsData },
        { data: auditData },
      ] = await Promise.all([
        client.rpc('admin_stats'),
        client
          .from('profiles')
          .select(
            'id, role, full_name, phone, created_at, drivers(service_code, max_students, plate_number, body_number, is_sharing_location), students(driver_id, grade_section, user_code, anon_id, is_sharing_location, is_absent_today)',
          )
          .order('created_at', { ascending: false }),
        client
          .from('parent_links')
          .select('id, student_id, parent_id, status, created_at')
          .order('created_at', { ascending: false }),
        client
          .from('ride_events')
          .select('id, student_id, driver_id, type, note, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
        client
          .from('feedback')
          .select('id, student_id, driver_id, comment, rating, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
        client
          .from('consents')
          .select('id, user_id, type, is_minor, guardian_name, accepted_at')
          .order('accepted_at', { ascending: false })
          .limit(100),
        client
          .from('audit_logs')
          .select('id, actor_id, action, target_id, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (statsData) {
        const s = statsData as Record<string, number>;
        this.remoteStats.set({
          totalUsers: s['total_users'] ?? 0,
          students: s['students'] ?? 0,
          drivers: s['drivers'] ?? 0,
          parents: s['parents'] ?? 0,
          assignedStudents: s['assigned_students'] ?? 0,
          activeDriversSharing: s['active_drivers_sharing'] ?? 0,
          rideEventsToday: s['ride_events_today'] ?? 0,
          pendingParentLinks: s['pending_parent_links'] ?? 0,
        });
      }

      let mappedUsers: AdminUserRecord[] = [];
      if (usersData) {
        mappedUsers = (usersData as Array<Record<string, unknown>>).map((u) => {
          const drv = u['drivers'] as Record<string, unknown> | null;
          const stu = u['students'] as Record<string, unknown> | null;
          return {
            id: String(u['id']),
            email: 'Managed in Auth',
            fullName: String(u['full_name']),
            role: u['role'] as UserRole,
            phone: (u['phone'] as string | null) ?? null,
            createdAt: String(u['created_at']),
            serviceCode: (drv?.['service_code'] as string | null) ?? null,
            maxStudents: (drv?.['max_students'] as number | null) ?? null,
            plateNumber: (drv?.['plate_number'] as string | null) ?? null,
            bodyNumber: (drv?.['body_number'] as string | null) ?? null,
            isSharingLocation:
              Boolean(drv?.['is_sharing_location']) || Boolean(stu?.['is_sharing_location']),
            driverId: (stu?.['driver_id'] as string | null) ?? null,
            gradeSection: (stu?.['grade_section'] as string | null) ?? null,
            userCode: (stu?.['user_code'] as string | null) ?? null,
            anonId: (stu?.['anon_id'] as string | null) ?? null,
            isAbsentToday: Boolean(stu?.['is_absent_today']),
          };
        });
        this.remoteUsers.set(mappedUsers);
      }

      const userMap = new Map(mappedUsers.map((u) => [u.id, u]));

      if (linksData) {
        this.remoteParentLinks.set(
          (linksData as Array<Record<string, unknown>>).map((row) => {
            const stu = userMap.get(String(row['student_id']));
            const par = userMap.get(String(row['parent_id']));
            const drv = stu?.driverId ? userMap.get(stu.driverId) : null;
            return {
              id: String(row['id']),
              studentId: String(row['student_id']),
              studentName: stu?.fullName ?? 'Student',
              gradeSection: stu?.gradeSection ?? '',
              userCode: stu?.userCode ?? '',
              parentId: String(row['parent_id']),
              parentName: par?.fullName ?? 'Parent',
              driverName: drv?.fullName ?? null,
              status: row['status'] as ParentLinkStatus,
              createdAt: String(row['created_at']),
            };
          }),
        );
      }

      if (ridesData) {
        this.remoteRideEvents.set(
          (ridesData as Array<Record<string, unknown>>).map((row) => {
            const stu = userMap.get(String(row['student_id']));
            const drv = userMap.get(String(row['driver_id']));
            return {
              id: String(row['id']),
              studentId: String(row['student_id']),
              studentName: stu?.fullName ?? 'Student',
              driverId: String(row['driver_id']),
              driverName: drv?.fullName ?? 'Driver',
              type: row['type'] as RideEventType,
              note: (row['note'] as string | null) ?? null,
              createdAt: String(row['created_at']),
            };
          }),
        );
      }

      if (fbData) {
        this.remoteFeedback.set(
          (fbData as Array<Record<string, unknown>>).map((row) => {
            const stu = userMap.get(String(row['student_id']));
            const drv = userMap.get(String(row['driver_id']));
            return {
              id: String(row['id']),
              studentId: String(row['student_id']),
              studentName: stu?.fullName ?? 'Student',
              driverId: String(row['driver_id']),
              driverName: drv?.fullName ?? 'Driver',
              comment: String(row['comment']),
              rating: row['rating'] != null ? Number(row['rating']) : null,
              createdAt: String(row['created_at']),
            };
          }),
        );
      }

      if (consentsData) {
        this.remoteConsents.set(
          (consentsData as Array<Record<string, unknown>>).map((row) => {
            const usr = userMap.get(String(row['user_id']));
            return {
              id: String(row['id']),
              userId: String(row['user_id']),
              userName: usr?.fullName ?? 'User',
              userRole: usr?.role ?? 'student',
              type: row['type'] as 'data_privacy' | 'minor_guardian' | 'terms',
              isMinor: Boolean(row['is_minor']),
              guardianName: (row['guardian_name'] as string | null) ?? null,
              acceptedAt: String(row['accepted_at']),
            };
          }),
        );
      }

      if (auditData) {
        this.remoteAuditLogs.set(
          (auditData as Array<Record<string, unknown>>).map((a) => {
            const actorId = (a['actor_id'] as string | null) ?? null;
            const targetId = (a['target_id'] as string | null) ?? null;
            return {
              id: String(a['id']),
              actorId,
              actorName: actorId ? userMap.get(actorId)?.fullName : 'System',
              action: String(a['action']),
              targetId,
              targetName: targetId ? userMap.get(targetId)?.fullName : undefined,
              metadata: (a['metadata'] as Record<string, unknown>) ?? {},
              createdAt: String(a['created_at']),
            };
          }),
        );
      }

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
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminCreateUser(input);
      this.toast.show(`Created ${input.role} account for ${input.fullName}`, 'success');
      return;
    }
    const { error } = await this.supabase.client.functions.invoke('admin-users', {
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
    if (error) throw new Error('Unable to create user');
    await this.refreshRemoteAdmin();
    this.toast.show(`Created ${input.role} account for ${input.fullName}`, 'success');
  }

  async updateUser(input: AdminUpdateUserInput): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminUpdateUser(input);
      this.toast.show('User profile updated', 'success');
      return;
    }
    const { error } = await this.supabase.client.functions.invoke('admin-users', {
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
    if (error) throw new Error('Unable to update user');
    await this.refreshRemoteAdmin();
    this.toast.show('User profile updated', 'success');
  }

  async deleteUser(userId: string): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminDeleteUser(userId);
      this.toast.show('User account removed', 'info');
      return;
    }
    const { error } = await this.supabase.client.functions.invoke(
      `admin-users?user_id=${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
    if (error) throw new Error('Unable to delete user');
    await this.refreshRemoteAdmin();
    this.toast.show('User account removed', 'info');
  }

  async setDriverCapacity(driverId: string, maxStudents: number): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminSetCapacity(driverId, maxStudents);
      this.toast.show(`Updated capacity to ${maxStudents}`, 'success');
      return;
    }
    const { error } = await this.supabase.client.rpc('admin_set_capacity', {
      p_driver_id: driverId,
      p_max_students: maxStudents,
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteAdmin();
    this.toast.show(`Updated capacity to ${maxStudents}`, 'success');
  }

  async assignStudent(studentId: string, driverId: string | null): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminAssignStudent(studentId, driverId);
      this.toast.show(driverId ? 'Student assigned to service' : 'Student unassigned', 'success');
      return;
    }
    const { error } = await this.supabase.client.rpc('admin_assign_student', {
      p_student_id: studentId,
      p_driver_id: driverId,
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteAdmin();
    this.toast.show(driverId ? 'Student assigned to service' : 'Student unassigned', 'success');
  }

  async respondParentLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.adminRespondParentLink(linkId, decision);
      this.toast.show(
        decision === 'approved' ? 'Parent link approved' : 'Parent link rejected',
        decision === 'approved' ? 'success' : 'info',
      );
      return;
    }
    const { error } = await this.supabase.client.rpc('respond_parent_link', {
      p_link_id: linkId,
      p_decision: decision,
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteAdmin();
    this.toast.show(
      decision === 'approved' ? 'Parent link approved' : 'Parent link rejected',
      decision === 'approved' ? 'success' : 'info',
    );
  }
}
