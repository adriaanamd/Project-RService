import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../../core/services/admin.service';

@Component({
  selector: 'app-admin-feedback-panel',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './feedback-panel.component.html',
  styleUrl: './feedback-panel.component.scss',
})
export class AdminFeedbackPanelComponent {
  readonly admin = inject(AdminService);

  readonly driverFilter = signal<string>('all');
  readonly search = signal('');
  readonly starSlots = [1, 2, 3, 4, 5];

  readonly drivers = computed(() =>
    this.admin.users().filter((u) => u.role === 'driver'),
  );

  readonly driverSummaries = computed(() => {
    const items = this.admin.feedbackList();
    return this.drivers().map((d) => {
      const driverItems = items.filter((f) => f.driverId === d.id);
      const rated = driverItems.filter((f) => f.rating != null);
      const avg =
        rated.length > 0
          ? rated.reduce((sum, f) => sum + (f.rating ?? 0), 0) / rated.length
          : null;
      return {
        driverId: d.id,
        driverName: d.fullName,
        serviceCode: d.serviceCode,
        reviewCount: driverItems.length,
        avgRating: avg,
      };
    });
  });

  readonly filteredFeedback = computed(() => {
    const drv = this.driverFilter();
    const q = this.search().trim().toLowerCase();
    return this.admin.feedbackList().filter((f) => {
      if (drv !== 'all' && f.driverId !== drv) return false;
      if (!q) return true;
      return [f.studentName, f.driverName, f.comment].join(' ').toLowerCase().includes(q);
    });
  });
}
