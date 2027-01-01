import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { AdminService } from '../../../../core/services/admin.service';

interface DonutSegment {
  label: string;
  count: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

interface BarColumn {
  label: string;
  count: number;
  color: string;
  x: number;
  height: number;
  y: number;
}

@Component({
  selector: 'app-admin-overview-charts',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './overview-charts.component.html',
  styleUrl: './overview-charts.component.scss',
})
export class AdminOverviewChartsComponent {
  readonly admin = inject(AdminService);

  private readonly radius = 42;
  readonly circumference = 2 * Math.PI * this.radius;

  readonly roleSegments = computed<DonutSegment[]>(() => {
    const users = this.admin.users();
    const total = users.length;
    const specs = [
      { label: 'Students', count: users.filter((u) => u.role === 'student').length, color: '#24a6b4' },
      { label: 'Drivers', count: users.filter((u) => u.role === 'driver').length, color: '#205873' },
      { label: 'Parents', count: users.filter((u) => u.role === 'parent').length, color: '#ffc30b' },
      { label: 'Admins', count: users.filter((u) => u.role === 'admin').length, color: '#78828c' },
    ];

    let cumulativeLength = 0;
    return specs.map((s) => {
      const share = total > 0 ? s.count / total : 0;
      const segLen = share * this.circumference;
      const segment: DonutSegment = {
        label: s.label,
        count: s.count,
        pct: Math.round(share * 100),
        color: s.color,
        dashArray: `${segLen} ${this.circumference - segLen}`,
        dashOffset: -cumulativeLength,
      };
      cumulativeLength += segLen;
      return segment;
    });
  });

  readonly rideColumns = computed<BarColumn[]>(() => {
    const events = this.admin.rideEvents();
    const raw = [
      { label: 'Pick Up', count: events.filter((e) => e.type === 'pickup').length, color: '#2e9b63' },
      { label: 'Drop', count: events.filter((e) => e.type === 'drop').length, color: '#205873' },
      { label: 'Absent', count: events.filter((e) => e.type === 'absent').length, color: '#d9534f' },
    ];
    const maxVal = Math.max(1, ...raw.map((r) => r.count));
    const maxBarHeight = 76;
    const baselineY = 98;
    const xPositions = [32, 96, 160];

    return raw.map((item, idx) => {
      const height = item.count > 0 ? Math.max(6, Math.round((item.count / maxVal) * maxBarHeight)) : 2;
      return {
        label: item.label,
        count: item.count,
        color: item.color,
        x: xPositions[idx],
        height,
        y: baselineY - height,
      };
    });
  });

  readonly driverBars = computed(() => {
    const users = this.admin.users();
    const drivers = users.filter((u) => u.role === 'driver');
    const students = users.filter((u) => u.role === 'student');

    return drivers.map((d) => {
      const assigned = students.filter((s) => s.driverId === d.id).length;
      const capacity = d.maxStudents || 7;
      const pct = Math.min(100, Math.round((assigned / capacity) * 100));
      return {
        id: d.id,
        name: d.fullName,
        code: d.serviceCode ?? '',
        assigned,
        capacity,
        pct,
      };
    });
  });

  readonly avgRating = computed(() => {
    const rated = this.admin.feedbackList().filter((f) => f.rating != null);
    if (!rated.length) return null;
    return rated.reduce((sum, f) => sum + (f.rating ?? 0), 0) / rated.length;
  });

  readonly totalEvents = computed(() => this.admin.rideEvents().length);
}
