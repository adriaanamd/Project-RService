import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUserRecord } from '../../../../core/models/admin.model';
import { AdminService } from '../../../../core/services/admin.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadCsv } from '../../../../core/utils/csv.util';
import { ConfirmModalComponent } from '../../../../shared/components/confirm-modal/confirm-modal.component';

@Component({
  selector: 'app-admin-users-panel',
  standalone: true,
  imports: [TitleCasePipe, DatePipe, FormsModule, ConfirmModalComponent],
  templateUrl: './users-panel.component.html',
  styleUrl: './users-panel.component.scss',
})
export class AdminUsersPanelComponent {
  readonly admin = inject(AdminService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly externalSearch = input<string>('');
  readonly openCreate = output<void>();
  readonly openEdit = output<AdminUserRecord>();
  readonly openDelete = output<AdminUserRecord>();

  readonly roleFilter = signal<string>('all');
  readonly statusFilter = signal<'all' | 'assigned' | 'unassigned' | 'absent'>('all');
  readonly localSearch = signal('');
  readonly pendingUnassign = signal<AdminUserRecord | null>(null);

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly students = computed(() =>
    this.admin.users().filter((u) => u.role === 'student'),
  );

  readonly roleCounts = computed(() => {
    const users = this.admin.users();
    return {
      all: users.length,
      student: users.filter((u) => u.role === 'student').length,
      driver: users.filter((u) => u.role === 'driver').length,
      parent: users.filter((u) => u.role === 'parent').length,
      admin: users.filter((u) => u.role === 'admin').length,
    };
  });

  readonly filteredUsers = computed(() => {
    const role = this.roleFilter();
    const status = this.statusFilter();
    const q = (this.localSearch() || this.externalSearch()).trim().toLowerCase();

    return this.admin.users().filter((u) => {
      if (role !== 'all' && u.role !== role) return false;
      if (status === 'assigned' && (u.role !== 'student' || !u.driverId)) return false;
      if (status === 'unassigned' && (u.role !== 'student' || Boolean(u.driverId))) return false;
      if (status === 'absent' && !u.isAbsentToday) return false;

      if (!q) return true;
      const haystack = [
        u.fullName,
        u.email,
        u.phone,
        u.serviceCode,
        u.userCode,
        u.gradeSection,
        u.plateNumber,
        u.bodyNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  driverCount(driverId: string): number {
    return this.students().filter((s) => s.driverId === driverId).length;
  }

  driverName(driverId: string | null | undefined): string {
    if (!driverId) return 'Unassigned';
    return this.drivers().find((d) => d.id === driverId)?.fullName ?? 'Assigned';
  }

  async onDriverSelectChange(student: AdminUserRecord, selectEl: HTMLSelectElement): Promise<void> {
    const driverId = selectEl.value;
    if (!driverId && student.driverId) {
      selectEl.value = student.driverId;
      this.pendingUnassign.set(student);
      return;
    }
    await this.assignStudent(student.id, driverId);
  }

  async confirmUnassign(): Promise<void> {
    const student = this.pendingUnassign();
    this.pendingUnassign.set(null);
    if (!student) return;
    await this.assignStudent(student.id, '');
  }

  async assignStudent(studentId: string, driverId: string): Promise<void> {
    try {
      await this.admin.assignStudent(studentId, driverId || null);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Assignment failed', 'error');
    }
  }

  exportCsv(): void {
    const rows = this.filteredUsers().map((u) => [
      u.fullName,
      u.role,
      u.email,
      u.phone ?? '',
      u.role === 'driver' ? u.serviceCode ?? '' : u.userCode ?? '',
      u.role === 'driver' ? `${u.plateNumber ?? ''} ${u.bodyNumber ?? ''}`.trim() : u.gradeSection ?? '',
      u.role === 'student' ? this.driverName(u.driverId) : '',
      u.createdAt,
    ]);
    downloadCsv(
      `rservice-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Full Name', 'Role', 'Email', 'Phone', 'Code', 'Grade / Vehicle', 'Assigned Driver', 'Created At'],
      rows,
    );
    this.toast.show(`Exported ${rows.length} user records`, 'info');
  }
}
