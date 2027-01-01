import { Component, computed, inject, output, signal } from '@angular/core';
import { AdminUserRecord } from '../../../../core/models/admin.model';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AdminFleetMapComponent } from '../fleet-map/fleet-map.component';

@Component({
  selector: 'app-admin-fleet-panel',
  standalone: true,
  imports: [AdminFleetMapComponent],
  templateUrl: './fleet-panel.component.html',
  styleUrl: './fleet-panel.component.scss',
})
export class AdminFleetPanelComponent {
  readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly openEdit = output<AdminUserRecord>();
  readonly focusedDriverId = signal<string | null>(null);

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly students = computed(() =>
    this.admin.users().filter((u) => u.role === 'student'),
  );

  studentsForDriver(driverId: string): AdminUserRecord[] {
    return this.students().filter((s) => s.driverId === driverId);
  }

  occupancyPct(driver: AdminUserRecord): number {
    const cap = driver.maxStudents || 7;
    const count = this.studentsForDriver(driver.id).length;
    return Math.min(100, Math.round((count / cap) * 100));
  }

  focusDriver(driverId: string): void {
    this.focusedDriverId.set(driverId);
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
}
