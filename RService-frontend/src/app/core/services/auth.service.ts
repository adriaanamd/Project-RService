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
import { ApiClientService, ApiSession } from './api-client.service';
import { DemoStoreService } from './demo-store.service';

interface AuthBundleResponse {
  session?: ApiSession;
  profile: UserProfile | null;
  driverDetails: DriverDetails | null;
  studentDetails: StudentDetails | null;
  assignedDriver: AssignedDriverInfo | null;
  assignedStudents: AssignedStudentItem[];
  parentLinks: ParentLinkView[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClientService);
  private readonly demo = inject(DemoStoreService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly currentUser = computed<UserProfile | null>(() => {
    if (this.api.isConfigured()) {
      return this.remoteProfile();
    }
    return this.demo.getCurrentUser();
  });

  readonly isAuthenticated = computed(() => Boolean(this.currentUser()));

  readonly driverDetails = computed<DriverDetails | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return null;
    if (this.api.isConfigured()) return this.remoteDriver();
    return this.demo.getDriverDetails(user.id);
  });

  readonly studentDetails = computed<StudentDetails | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'student') return null;
    if (this.api.isConfigured()) return this.remoteStudent();
    return this.demo.getStudentDetails(user.id);
  });

  readonly assignedDriver = computed<AssignedDriverInfo | null>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'student') return null;
    if (this.api.isConfigured()) return this.remoteAssignedDriver();
    return this.demo.getAssignedDriver(user.id);
  });

  readonly assignedStudents = computed<AssignedStudentItem[]>(() => {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return [];
    if (this.api.isConfigured()) return this.remoteAssignedStudents();
    return this.demo.getAssignedStudents(user.id);
  });

  readonly parentLinks = computed<ParentLinkView[]>(() => {
    const user = this.currentUser();
    if (!user) return [];
    if (this.api.isConfigured()) return this.remoteParentLinks();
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
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const bundle = await this.api.request<AuthBundleResponse>('auth/session');
      this.applyBundle(bundle);
    } catch {
      this.clearRemoteState();
    }
  }

  async refreshCurrentProfile(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    const bundle = await this.api.request<AuthBundleResponse>('profile');
    this.applyBundle(bundle);
  }

  async signIn(email: string, password: string): Promise<UserProfile> {
    this.loading.set(true);
    try {
      if (!this.api.isConfigured()) {
        return this.demo.signIn(email, password);
      }
      const res = await this.api.request<AuthBundleResponse>('auth/signin', {
        method: 'POST',
        auth: false,
        body: { email, password },
      });
      if (res.session) {
        this.api.setSession(res.session);
      }
      this.applyBundle(res);
      if (!res.profile) {
        throw new Error('Profile could not be loaded');
      }
      return res.profile;
    } finally {
      this.loading.set(false);
    }
  }

  async signUp(payload: SignupPayload): Promise<UserProfile> {
    this.loading.set(true);
    try {
      if (!this.api.isConfigured()) {
        return this.demo.signUp(payload);
      }
      const res = await this.api.request<AuthBundleResponse>('auth/signup', {
        method: 'POST',
        auth: false,
        body: {
          role: payload.role,
          email: payload.email.trim(),
          fullName: payload.fullName.trim(),
          password: payload.password,
          gradeSection: payload.gradeSection,
          serviceCode: payload.serviceCode,
          studentUserCode: payload.studentUserCode,
          isMinor: payload.isMinor,
          guardianName: payload.guardianName,
        },
      });
      if (res.session) {
        this.api.setSession(res.session);
      }
      this.applyBundle(res);
      if (!res.profile) {
        throw new Error('Profile could not be created');
      }
      return res.profile;
    } finally {
      this.loading.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (!this.api.isConfigured()) {
      this.demo.signOut();
      await this.router.navigateByUrl('/signin');
      return;
    }
    try {
      if (this.api.session()) {
        await this.api.request('auth/signout', { method: 'POST' });
      }
    } catch {
      // Proceed with local session teardown even if remote revoke fails
    } finally {
      this.clearRemoteState();
    }
    await this.router.navigateByUrl('/signin');
  }

  async changePassword(newPassword: string): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Not authenticated');
    if (!this.api.isConfigured()) {
      this.demo.changePassword(user.id, newPassword);
      return;
    }
    await this.api.request('auth/password', {
      method: 'POST',
      body: { newPassword },
    });
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!this.api.isConfigured()) {
      return;
    }
    await this.api.request('auth/reset-password', {
      method: 'POST',
      auth: false,
      body: { email: email.trim() },
    });
  }

  async deleteAccount(): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.api.isConfigured()) {
      this.demo.deleteAccount(user.id);
      await this.router.navigateByUrl('/welcome');
      return;
    }
    await this.api.request('delete-account', { method: 'POST' });
    this.clearRemoteState();
    await this.router.navigateByUrl('/welcome');
  }

  async joinService(serviceCode: string): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Not authenticated');
    if (!this.api.isConfigured()) {
      this.demo.joinService(user.id, serviceCode);
      return;
    }
    const bundle = await this.api.request<AuthBundleResponse>('services/join', {
      method: 'POST',
      body: { serviceCode: serviceCode.trim() },
    });
    this.applyBundle(bundle);
  }

  async leaveService(): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.api.isConfigured()) {
      this.demo.leaveService(user.id);
      return;
    }
    const bundle = await this.api.request<AuthBundleResponse>('services/leave', {
      method: 'POST',
    });
    this.applyBundle(bundle);
  }

  async updateDriverVehicle(plateNumber: string, bodyNumber: string): Promise<void> {
    const user = this.currentUser();
    if (!user || user.role !== 'driver') return;
    if (!this.api.isConfigured()) {
      this.demo.updateDriverVehicle(user.id, plateNumber, bodyNumber);
      return;
    }
    const bundle = await this.api.request<AuthBundleResponse>('profile/vehicle', {
      method: 'PATCH',
      body: { plateNumber, bodyNumber },
    });
    this.applyBundle(bundle);
  }

  async requestParentLink(userCode: string): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.api.isConfigured()) {
      this.demo.requestParentLink(user.id, userCode);
      return;
    }
    const bundle = await this.api.request<AuthBundleResponse>('parent-links/request', {
      method: 'POST',
      body: { userCode: userCode.trim() },
    });
    this.applyBundle(bundle);
  }

  async respondParentLink(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    if (!this.api.isConfigured()) {
      this.demo.respondParentLink(linkId, decision);
      return;
    }
    const bundle = await this.api.request<AuthBundleResponse>('parent-links/respond', {
      method: 'POST',
      body: { linkId, decision },
    });
    this.applyBundle(bundle);
  }

  private applyBundle(bundle: AuthBundleResponse): void {
    this.remoteProfile.set(bundle.profile);
    this.remoteDriver.set(bundle.driverDetails);
    this.remoteStudent.set(bundle.studentDetails);
    this.remoteAssignedDriver.set(bundle.assignedDriver);
    this.remoteAssignedStudents.set(bundle.assignedStudents ?? []);
    this.remoteParentLinks.set(bundle.parentLinks ?? []);
  }

  private clearRemoteState(): void {
    this.api.clearSession();
    this.remoteProfile.set(null);
    this.remoteDriver.set(null);
    this.remoteStudent.set(null);
    this.remoteAssignedDriver.set(null);
    this.remoteAssignedStudents.set([]);
    this.remoteParentLinks.set([]);
  }
}
