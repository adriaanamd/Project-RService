import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AssignedDriverInfo,
  AssignedStudentItem,
  DriverDetails,
  ParentLinkView,
  SignupPayload,
  StudentDetails,
  UserProfile,
} from '../models/user.model';
import { DemoStoreService } from './demo-store.service';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly demo = inject(DemoStoreService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly currentUser = computed<UserProfile | null>(() => {
    if (this.supabase.isConfigured()) {
      return this.remoteProfile();
    }
    return this.demo.getCurrentUser();
  });

  readonly isAuthenticated = computed(() => Boolean(this.currentUser()));

  readonly driverDetails = computed<DriverDetails | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return null;
    if (this.supabase.isConfigured()) return this.remoteDriver();
    return this.demo.getDriverDetails(user.id);
  });

  readonly studentDetails = computed<StudentDetails | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'student') return null;
    if (this.supabase.isConfigured()) return this.remoteStudent();
    return this.demo.getStudentDetails(user.id);
  });

  readonly assignedDriver = computed<AssignedDriverInfo | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'student') return null;
    if (this.supabase.isConfigured()) return this.remoteAssignedDriver();
    return this.demo.getAssignedDriver(user.id);
  });

  readonly assignedStudents = computed<AssignedStudentItem[]>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return [];
    if (this.supabase.isConfigured()) return this.remoteAssignedStudents();
    return this.demo.getAssignedStudents(user.id);
  });

  readonly parentLinks = computed<ParentLinkView[]>(() => {
    const user = this.currentUser();
    if (!user) return [];
    if (this.supabase.isConfigured()) return this.remoteParentLinks();
    if (user.role === 'parent') return this.demo.getParentLinksForParent(user.id);
    if (user.role === 'student') return this.demo.getParentLinksForStudent(user.id);
    return [];
  });

  private readonly remoteProfile = signal<UserProfile | null>(null);
  private readonly remoteDriver = signal<DriverDetails | null>(null);
  private readonly remoteStudent = signal<StudentDetails | null>(null);
  private readonly remoteAssignedDriver = signal<AssignedDriverInfo | null>(null);
  private readonly remoteAssignedStudents = signal<AssignedStudentItem[]>([]);
  private readonly remoteParentLinks = signal<ParentLinkView[]>([]);

  async restoreSession(): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) return;
    const { data } = await this.supabase.client.auth.getSession();
    if (data.session?.user) {
      await this.refreshRemoteProfile(data.session.user.id, data.session.user.email ?? '');
    }
  }

  async refreshCurrentProfile(): Promise<void> {
    const user = this.currentUser();
    if (user && this.supabase.isConfigured()) {
      await this.refreshRemoteProfile(user.id, user.email);
    }
  }

  async signIn(email: string, password: string): Promise<UserProfile> {
    this.loading.set(true);
    try {
      if (!this.supabase.isConfigured() || !this.supabase.client) {
        return this.demo.signIn(email, password);
      }
      const { data, error } = await this.supabase.client.auth.signInWithPassword({ email, password });
      if (error || !data.user) throw new Error('Invalid email or password');
      await this.refreshRemoteProfile(data.user.id, data.user.email ?? email);
      return this.remoteProfile()!;
    } finally {
      this.loading.set(false);
    }
  }

  async signUp(payload: SignupPayload): Promise<UserProfile> {
    this.loading.set(true);
    try {
      if (!this.supabase.isConfigured() || !this.supabase.client) {
        return this.demo.signUp(payload);
      }
      const { data, error } = await this.supabase.client.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: { data: { full_name: payload.fullName.trim() } },
      });
      if (error || !data.user) throw new Error(error?.message ?? 'Sign up failed');

      const { error: rpcErr } = await this.supabase.client.rpc('complete_signup', {
        p_role: payload.role,
        p_full_name: payload.fullName.trim(),
        p_grade_section: payload.gradeSection ?? null,
        p_service_code: payload.serviceCode ?? null,
        p_student_user_code: payload.studentUserCode ?? null,
        p_is_minor: payload.isMinor,
        p_guardian_name: payload.guardianName ?? null,
      });
      if (rpcErr) throw new Error(rpcErr.message);

      await this.refreshRemoteProfile(data.user.id, payload.email);
      return this.remoteProfile()!;
    } finally {
      this.loading.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.signOut();
      await this.router.navigateByUrl('/signin');
      return;
    }
    await this.supabase.client.rpc('toggle_location_sharing', { p_enabled: false });
    await this.supabase.client.auth.signOut();
    this.remoteProfile.set(null);
    this.remoteDriver.set(null);
    this.remoteStudent.set(null);
    this.remoteAssignedDriver.set(null);
    this.remoteAssignedStudents.set([]);
    this.remoteParentLinks.set([]);
    await this.router.navigateByUrl('/signin');
  }

  async changePassword(newPassword: string): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Not authenticated');
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.changePassword(user.id, newPassword);
      return;
    }
    const { error } = await this.supabase.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      return;
    }
    const { error } = await this.supabase.client.auth.resetPasswordForEmail(email.trim());
    if (error) throw new Error(error.message);
  }

  async deleteAccount(): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.deleteAccount(user.id);
      await this.router.navigateByUrl('/welcome');
      return;
    }
    const { error } = await this.supabase.client.functions.invoke('delete-account', {
      method: 'POST',
    });
    if (error) throw new Error('Failed to delete account');
    await this.supabase.client.auth.signOut();
    this.remoteProfile.set(null);
    await this.router.navigateByUrl('/welcome');
  }

  async joinService(serviceCode: string): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Not authenticated');
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.joinService(user.id, serviceCode);
      return;
    }
    const { error } = await this.supabase.client.rpc('join_service', {
      p_service_code: serviceCode.trim(),
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteProfile(user.id, user.email);
  }

  async leaveService(): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.leaveService(user.id);
      return;
    }
    const { error } = await this.supabase.client.rpc('leave_service');
    if (error) throw new Error(error.message);
    await this.refreshRemoteProfile(user.id, user.email);
  }

  async updateDriverVehicle(plateNumber: string, bodyNumber: string): Promise<void> {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return;
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.updateDriverVehicle(user.id, plateNumber, bodyNumber);
      return;
    }
    const { error } = await this.supabase.client
      .from('drivers')
      .update({ plate_number: plateNumber, body_number: bodyNumber })
      .eq('user_id', user.id);
    if (error) throw new Error(error.message);
    await this.refreshRemoteProfile(user.id, user.email);
  }

  async requestParentLink(userCode: string): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.requestParentLink(user.id, userCode);
      return;
    }
    const { error } = await this.supabase.client.rpc('request_parent_link', {
      p_user_code: userCode.trim(),
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteProfile(user.id, user.email);
  }

  async respondParentLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.respondParentLink(linkId, decision);
      return;
    }
    const { error } = await this.supabase.client.rpc('respond_parent_link', {
      p_link_id: linkId,
      p_decision: decision,
    });
    if (error) throw new Error(error.message);
    await this.refreshRemoteProfile(user.id, user.email);
  }

  private async refreshRemoteProfile(userId: string, email: string): Promise<void> {
    const client = this.supabase.client;
    if (!client) return;
    const { data: prof } = await client
      .from('profiles')
      .select('id, role, full_name, phone, avatar_url, created_at')
      .eq('id', userId)
      .single();

    if (!prof) return;
    this.remoteProfile.set({
      id: prof.id,
      email,
      role: prof.role,
      fullName: prof.full_name,
      phone: prof.phone,
      avatarUrl: prof.avatar_url,
      createdAt: prof.created_at,
    });

    if (prof.role === 'driver') {
      const { data: drv } = await client
        .from('drivers')
        .select('*')
        .eq('user_id', userId)
        .single();
      if (drv) {
        this.remoteDriver.set({
          userId: drv.user_id,
          serviceCode: drv.service_code,
          maxStudents: drv.max_students,
          plateNumber: drv.plate_number,
          bodyNumber: drv.body_number,
          isSharingLocation: drv.is_sharing_location,
        });
      }
      const { data: stus } = await client
        .from('students')
        .select('user_id, grade_section, user_code, is_sharing_location, is_absent_today, profiles(full_name)')
        .eq('driver_id', userId);
      this.remoteAssignedStudents.set(
        (stus ?? []).map((s: Record<string, unknown>) => ({
          userId: String(s['user_id']),
          fullName: String((s['profiles'] as { full_name?: string } | null)?.full_name ?? 'Student'),
          gradeSection: String(s['grade_section'] ?? ''),
          userCode: String(s['user_code'] ?? ''),
          isSharingLocation: Boolean(s['is_sharing_location']),
          isAbsentToday: Boolean(s['is_absent_today']),
        })),
      );
    } else if (prof.role === 'student') {
      const { data: stu } = await client
        .from('students')
        .select('*')
        .eq('user_id', userId)
        .single();
      if (stu) {
        this.remoteStudent.set({
          userId: stu.user_id,
          driverId: stu.driver_id,
          gradeSection: stu.grade_section,
          userCode: stu.user_code,
          anonId: stu.anon_id,
          isSharingLocation: stu.is_sharing_location,
          isAbsentToday: stu.is_absent_today,
          absentDate: stu.absent_date,
        });
      }
      const { data: drvRpc } = await client.rpc('get_my_driver');
      if (drvRpc) {
        this.remoteAssignedDriver.set({
          driverId: drvRpc.driver_id,
          fullName: drvRpc.full_name,
          phone: drvRpc.phone,
          serviceCode: drvRpc.service_code,
          plateNumber: drvRpc.plate_number,
          bodyNumber: drvRpc.body_number,
          maxStudents: drvRpc.max_students,
          isSharingLocation: drvRpc.is_sharing_location,
        });
      } else {
        this.remoteAssignedDriver.set(null);
      }

      const { data: links } = await client
        .from('parent_links')
        .select('id, student_id, parent_id, status, profiles!parent_links_parent_id_fkey(full_name)')
        .eq('student_id', userId);
      this.remoteParentLinks.set(
        (links ?? []).map((l: Record<string, unknown>) => ({
          linkId: String(l['id']),
          studentId: String(l['student_id']),
          parentId: String(l['parent_id']),
          studentName: prof.full_name,
          parentName: String((l['profiles'] as { full_name?: string } | null)?.full_name ?? 'Parent'),
          gradeSection: stu?.grade_section ?? '',
          userCode: stu?.user_code ?? '',
          status: l['status'] as ParentLinkView['status'],
          isSharingLocation: stu?.is_sharing_location ?? false,
          isAbsentToday: stu?.is_absent_today ?? false,
          driverId: stu?.driver_id ?? null,
        })),
      );
    } else if (prof.role === 'parent') {
      const { data: children } = await client.rpc('get_my_children');
      const rows = (children as Array<Record<string, unknown>>) ?? [];
      this.remoteParentLinks.set(
        rows.map((r) => ({
          linkId: String(r['link_id']),
          studentId: String(r['student_id']),
          parentId: userId,
          studentName: String(r['full_name'] ?? 'Student'),
          gradeSection: String(r['grade_section'] ?? ''),
          userCode: String(r['user_code'] ?? ''),
          status: r['status'] as ParentLinkView['status'],
          isSharingLocation: Boolean(r['is_sharing_location']),
          isAbsentToday: Boolean(r['is_absent_today']),
          driverId: (r['driver_id'] as string | null) ?? null,
          driverName: (r['driver_name'] as string | null) ?? null,
          driverPlate: (r['driver_plate'] as string | null) ?? null,
          driverBody: (r['driver_body'] as string | null) ?? null,
        })),
      );
    }
  }
}
