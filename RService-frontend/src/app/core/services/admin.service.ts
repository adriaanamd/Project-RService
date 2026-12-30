import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AdminStats, AdminUserRecord, AuditLogEntry } from '../models/admin.model';
import { LiveLocation } from '../models/location.model';
import { UserRole } from '../models/user.model';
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
  private readonly remoteAuditLogs = signal<AuditLogEntry[]>([]);

  readonly stats = computed<AdminStats>(() =>
    this.supabase.isConfigured() ? this.remoteStats() : this.demo.getAdminStats(),
  );

  readonly users = computed<AdminUserRecord[]>(() =>
    this.supabase.isConfigured() ? this.remoteUsers() : this.demo.getAdminUsers(),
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

  async refreshRemoteAdmin(): Promise<void> {
    const client = this.supabase.client;
    if (!client) return;

    const [{ data: statsData }, { data: usersData }, { data: auditData }] = await Promise.all([
      client.rpc('admin_stats'),
      client
        .from('profiles')
        .select(
          'id, role, full_name, created_at, drivers(service_code, max_students, plate_number, body_number), students(driver_id, grade_section, user_code)',
        )
        .order('created_at', { ascending: false }),
      client
        .from('audit_logs')
        .select('id, actor_id, action, target_id, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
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

    if (usersData) {
      this.remoteUsers.set(
        (usersData as Array<Record<string, unknown>>).map((u) => {
          const drv = u['drivers'] as Record<string, unknown> | null;
          const stu = u['students'] as Record<string, unknown> | null;
          return {
            id: String(u['id']),
            email: '—',
            fullName: String(u['full_name']),
            role: u['role'] as UserRole,
            createdAt: String(u['created_at']),
            serviceCode: (drv?.['service_code'] as string | null) ?? null,
            maxStudents: (drv?.['max_students'] as number | null) ?? null,
            plateNumber: (drv?.['plate_number'] as string | null) ?? null,
            bodyNumber: (drv?.['body_number'] as string | null) ?? null,
            driverId: (stu?.['driver_id'] as string | null) ?? null,
            gradeSection: (stu?.['grade_section'] as string | null) ?? null,
            userCode: (stu?.['user_code'] as string | null) ?? null,
          };
        }),
      );
    }

    if (auditData) {
      this.remoteAuditLogs.set(
        (auditData as Array<Record<string, unknown>>).map((a) => ({
          id: String(a['id']),
          actorId: (a['actor_id'] as string | null) ?? null,
          action: String(a['action']),
          targetId: (a['target_id'] as string | null) ?? null,
          metadata: (a['metadata'] as Record<string, unknown>) ?? {},
          createdAt: String(a['created_at']),
        })),
      );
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
}
