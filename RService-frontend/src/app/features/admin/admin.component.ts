import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UserRole } from '../../core/models/user.model';
import { AdminService } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [TitleCasePipe, DatePipe, FormsModule],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
})
export class AdminComponent {
  readonly admin = inject(AdminService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly activeTab = signal<'users' | 'fleet' | 'audit'>('users');
  readonly roleFilter = signal<string>('all');

  // Create user modal state
  readonly showCreateModal = signal(false);
  readonly newEmail = signal('');
  readonly newName = signal('');
  readonly newPassword = signal('');
  readonly newRole = signal<UserRole>('student');
  readonly newGrade = signal('');
  readonly newMaxStudents = signal(7);

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly students = computed(() =>
    this.admin.users().filter((u) => u.role === 'student'),
  );

  readonly filteredUsers = computed(() => {
    const f = this.roleFilter();
    return f === 'all' ? this.admin.users() : this.admin.users().filter((u) => u.role === f);
  });

  driverCount(driverId: string): number {
    return this.students().filter((s) => s.driverId === driverId).length;
  }

  async createUser(): Promise<void> {
    if (!this.newEmail().trim() || !this.newName().trim() || !this.newPassword()) {
      this.toast.show('Email, Full Name, and Password are required', 'error');
      return;
    }
    try {
      await this.admin.createUser({
        email: this.newEmail(),
        fullName: this.newName(),
        password: this.newPassword(),
        role: this.newRole(),
        gradeSection: this.newGrade(),
        maxStudents: this.newMaxStudents(),
      });
      this.newEmail.set('');
      this.newName.set('');
      this.newPassword.set('');
      this.showCreateModal.set(false);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to create user', 'error');
    }
  }

  async updateCapacity(driverId: string, rawVal: string): Promise<void> {
    const val = Number(rawVal);
    if (!Number.isFinite(val)) return;
    try {
      await this.admin.setDriverCapacity(driverId, val);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Capacity update failed', 'error');
    }
  }

  async assignStudent(studentId: string, driverId: string): Promise<void> {
    try {
      await this.admin.assignStudent(studentId, driverId || null);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Assignment failed', 'error');
    }
  }
}
