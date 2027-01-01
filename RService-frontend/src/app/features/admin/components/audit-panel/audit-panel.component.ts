import { DatePipe, JsonPipe, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadCsv } from '../../../../core/utils/csv.util';

@Component({
  selector: 'app-admin-audit-panel',
  standalone: true,
  imports: [DatePipe, JsonPipe, TitleCasePipe, FormsModule],
  templateUrl: './audit-panel.component.html',
  styleUrl: './audit-panel.component.scss',
})
export class AdminAuditPanelComponent {
  readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly subView = signal<'audit' | 'consents'>('audit');
  readonly categoryFilter = signal<'all' | 'admin' | 'user' | 'parent' | 'system'>('all');
  readonly search = signal('');

  readonly filteredLogs = computed(() => {
    const cat = this.categoryFilter();
    const q = this.search().trim().toLowerCase();
    return this.admin.auditLogs().filter((log) => {
      if (cat !== 'all' && !log.action.startsWith(`${cat}.`)) return false;
      if (!q) return true;
      const hay = [
        log.actorName,
        log.action,
        log.targetName,
        log.targetId,
        JSON.stringify(log.metadata),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  readonly filteredConsents = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.admin.consents().filter((c) => {
      if (!q) return true;
      return [c.userName, c.guardianName, c.type, c.userRole]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  });

  consentLabel(type: 'data_privacy' | 'minor_guardian' | 'terms'): string {
    switch (type) {
      case 'data_privacy':
        return 'R.A. 10173 Data Privacy';
      case 'minor_guardian':
        return 'Minor Guardian Consent';
      case 'terms':
        return 'Terms & Conditions';
    }
  }

  exportAuditCsv(): void {
    const rows = this.filteredLogs().map((log) => [
      log.createdAt,
      log.actorName || log.actorId || 'System',
      log.action,
      log.targetName || log.targetId || '',
      JSON.stringify(log.metadata),
    ]);
    downloadCsv(
      `rservice-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Action', 'Target', 'Metadata'],
      rows,
    );
    this.toast.show(`Exported ${rows.length} audit log entries`, 'info');
  }

  exportConsentsCsv(): void {
    const rows = this.filteredConsents().map((c) => [
      c.userName,
      c.userRole,
      this.consentLabel(c.type),
      c.isMinor ? 'Yes' : 'No',
      c.guardianName ?? '',
      c.acceptedAt,
    ]);
    downloadCsv(
      `rservice-consents-${new Date().toISOString().slice(0, 10)}.csv`,
      ['User', 'Role', 'Consent Type', 'Minor', 'Guardian Name', 'Accepted At'],
      rows,
    );
    this.toast.show(`Exported ${rows.length} consent records`, 'info');
  }
}
