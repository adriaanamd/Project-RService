import { Injectable, computed, inject } from '@angular/core';
import { AdminStats, AdminUserRecord, AuditLogEntry } from '../models/admin.model';
import { LiveLocation } from '../models/location.model';
import { UserRole } from '../models/user.model';
import { DemoStoreService } from './demo-store.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly demo = inject(DemoStoreService);
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);

  readonly stats = computed<AdminStats>(() => this.demo.getAdminStats());
  readonly users = computed<AdminUserRecord[]>(() => this.demo.getAdminUsers());
  readonly auditLogs = computed<AuditLogEntry[]>(() => this.demo.getAuditLogs());

  readonly fleetLocations = computed<LiveLocation[]>(() => {
    const admin = this.demo.getCurrentUser();
    if (!admin) return [];
    return this.demo.getVisibleLocations(admin.id);
  });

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
  }
}
