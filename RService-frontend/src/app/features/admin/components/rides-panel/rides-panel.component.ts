import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RideEventType } from '../../../../core/models/ride.model';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadCsv } from '../../../../core/utils/csv.util';

@Component({
  selector: 'app-admin-rides-panel',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './rides-panel.component.html',
  styleUrl: './rides-panel.component.scss',
})
export class AdminRidesPanelComponent {
  readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly typeFilter = signal<'all' | RideEventType>('all');
  readonly driverFilter = signal<string>('all');
  readonly search = signal('');

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly counts = computed(() => {
    const evts = this.admin.rideEvents();
    return {
      all: evts.length,
      pickup: evts.filter((e) => e.type === 'pickup').length,
      drop: evts.filter((e) => e.type === 'drop').length,
      absent: evts.filter((e) => e.type === 'absent').length,
    };
  });

  readonly filteredEvents = computed(() => {
    const type = this.typeFilter();
    const drv = this.driverFilter();
    const q = this.search().trim().toLowerCase();

    return this.admin.rideEvents().filter((e) => {
      if (type !== 'all' && e.type !== type) return false;
      if (drv !== 'all' && e.driverId !== drv) return false;
      if (!q) return true;
      const hay = [e.studentName, e.driverName, e.note, e.type].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  });

  exportCsv(): void {
    const rows = this.filteredEvents().map((e) => [
      e.createdAt,
      e.type.toUpperCase(),
      e.studentName ?? e.studentId,
      e.driverName ?? e.driverId,
      e.note ?? '',
    ]);
    downloadCsv(
      `rservice-ride-events-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Type', 'Student', 'Driver', 'Note'],
      rows,
    );
    this.toast.show(`Exported ${rows.length} ride events`, 'info');
  }
}
