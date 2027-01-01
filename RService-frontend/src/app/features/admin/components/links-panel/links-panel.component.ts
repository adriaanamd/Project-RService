import { TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ParentLinkStatus } from '../../../../core/models/user.model';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-admin-links-panel',
  standalone: true,
  imports: [TitleCasePipe, FormsModule],
  templateUrl: './links-panel.component.html',
  styleUrl: './links-panel.component.scss',
})
export class AdminLinksPanelComponent {
  readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly statusFilter = signal<'all' | ParentLinkStatus>('all');
  readonly search = signal('');

  readonly counts = computed(() => {
    const links = this.admin.parentLinks();
    return {
      all: links.length,
      pending: links.filter((l) => l.status === 'pending').length,
      approved: links.filter((l) => l.status === 'approved').length,
      rejected: links.filter((l) => l.status === 'rejected').length,
    };
  });

  readonly filteredLinks = computed(() => {
    const status = this.statusFilter();
    const q = this.search().trim().toLowerCase();
    return this.admin.parentLinks().filter((l) => {
      if (status !== 'all' && l.status !== status) return false;
      if (!q) return true;
      return [l.parentName, l.studentName, l.userCode, l.gradeSection, l.driverName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  });

  async respond(linkId: string, decision: 'approved' | 'rejected'): Promise<void> {
    try {
      await this.admin.respondParentLink(linkId, decision);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to update parent link', 'error');
    }
  }
}
