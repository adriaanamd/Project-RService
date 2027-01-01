import { TitleCasePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUpdateUserInput, AdminUserRecord } from '../../../../core/models/admin.model';
import { UserRole } from '../../../../core/models/user.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TripleConfirmModalComponent } from '../../../../shared/components/triple-confirm-modal/triple-confirm-modal.component';

export interface CreateUserFormPayload {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  gradeSection: string;
  maxStudents: number;
}

@Component({
  selector: 'app-admin-user-modals',
  standalone: true,
  imports: [FormsModule, TitleCasePipe, TripleConfirmModalComponent],
  templateUrl: './user-modals.component.html',
  styleUrl: './user-modals.component.scss',
})
export class AdminUserModalsComponent {
  private readonly toast = inject(ToastService);

  readonly showCreate = input<boolean>(false);
  readonly editTarget = input<AdminUserRecord | null>(null);
  readonly deleteTarget = input<AdminUserRecord | null>(null);
  readonly busy = input<boolean>(false);

  readonly closeCreate = output<void>();
  readonly submitCreate = output<CreateUserFormPayload>();
  readonly closeEdit = output<void>();
  readonly submitEdit = output<AdminUpdateUserInput>();
  readonly closeDelete = output<void>();
  readonly confirmDelete = output<string>();

  // Create form state
  readonly createRole = signal<UserRole>('student');
  readonly createName = signal('');
  readonly createEmail = signal('');
  readonly createPassword = signal('');
  readonly createGrade = signal('');
  readonly createMaxStudents = signal(7);

  // Edit form state
  readonly editName = signal('');
  readonly editPhone = signal('');
  readonly editGrade = signal('');
  readonly editPlate = signal('');
  readonly editBody = signal('');

  readonly deleteUserImpacts = [
    'Permanently deletes authentication access and profile details for this account.',
    'Removes any active parent-student monitoring links, live GPS locations, and shuttle chat memberships.',
    'Writes an immutable admin.user_deleted entry to the governance audit log.',
  ];

  readonly assignableRoles: ReadonlyArray<{ value: UserRole; label: string }> = [
    { value: 'student', label: 'Student' },
    { value: 'driver', label: 'Driver' },
    { value: 'parent', label: 'Parent' },
    { value: 'admin', label: 'Admin' },
  ];

  constructor() {
    effect(() => {
      const target = this.editTarget();
      if (target) {
        this.editName.set(target.fullName);
        this.editPhone.set(target.phone ?? '');
        this.editGrade.set(target.gradeSection ?? '');
        this.editPlate.set(target.plateNumber ?? '');
        this.editBody.set(target.bodyNumber ?? '');
      }
    });
  }

  onCreateSubmit(): void {
    const email = this.createEmail().trim();
    const fullName = this.createName().trim();
    const password = this.createPassword();

    if (!fullName || !email || !password) {
      this.toast.show('Full Name, Email, and Password are required', 'error');
      return;
    }
    if (password.length < 8) {
      this.toast.show('Password must be at least 8 characters', 'error');
      return;
    }

    this.submitCreate.emit({
      email,
      fullName,
      password,
      role: this.createRole(),
      gradeSection: this.createGrade().trim(),
      maxStudents: Number(this.createMaxStudents()) || 7,
    });

    this.createName.set('');
    this.createEmail.set('');
    this.createPassword.set('');
    this.createGrade.set('');
    this.createMaxStudents.set(7);
  }

  onEditSubmit(): void {
    const target = this.editTarget();
    if (!target) return;
    if (!this.editName().trim()) {
      this.toast.show('Full Name is required', 'error');
      return;
    }
    this.submitEdit.emit({
      userId: target.id,
      fullName: this.editName().trim(),
      phone: this.editPhone().trim(),
      ...(target.role === 'student' ? { gradeSection: this.editGrade().trim() } : {}),
      ...(target.role === 'driver'
        ? { plateNumber: this.editPlate().trim(), bodyNumber: this.editBody().trim() }
        : {}),
    });
  }
}
