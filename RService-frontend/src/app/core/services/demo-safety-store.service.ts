import { Injectable, computed, signal } from '@angular/core';
import {
  HeuristicDecision,
  SafetyAlertRecord,
  SafetyIncidentEvent,
  SafetyIncidentRecord,
  SafetyIncidentStatus,
  SafetyStats,
  TelemetrySample,
} from '../safety/safety.model';
import {
  DemoSafetyState,
  applyAdminTransition,
  computeDemoSafetyStats,
  createInitialSafetyState,
  upsertDemoDecisionIncident,
} from './demo-safety-admin.helper';

const STORAGE_KEY = 'rservice_demo_safety_v1';

@Injectable({ providedIn: 'root' })
export class DemoSafetyStoreService {
  private readonly state = signal<DemoSafetyState>(this.load());

  readonly incidents = computed<SafetyIncidentRecord[]>(() => this.state().incidents);
  readonly events = computed<SafetyIncidentEvent[]>(() => this.state().events);
  readonly alerts = computed<SafetyAlertRecord[]>(() => this.state().alerts);
  readonly stats = computed<SafetyStats>(() => computeDemoSafetyStats(this.state().incidents));

  getManifest(driverId: string): { teachers: number; studentsOverride: number | null } {
    return this.state().manifestByDriver[driverId] ?? { teachers: 0, studentsOverride: null };
  }

  setManifest(driverId: string, teachers: number, studentsOverride: number | null): void {
    const safeTeachers = Math.max(0, Math.min(10, Math.round(teachers)));
    const safeStudents =
      studentsOverride === null ? null : Math.max(0, Math.min(60, Math.round(studentsOverride)));
    this.update({
      ...this.state(),
      manifestByDriver: {
        ...this.state().manifestByDriver,
        [driverId]: { teachers: safeTeachers, studentsOverride: safeStudents },
      },
    });
  }

  recordDecision(params: {
    driverId: string;
    driverName: string;
    reportedByUserId: string | null;
    decision: HeuristicDecision;
    driverSamples: ReadonlyArray<TelemetrySample>;
    isSimulation?: boolean;
  }): SafetyIncidentRecord | null {
    const result = upsertDemoDecisionIncident(this.state(), params);
    if (result.incident) {
      this.update(result.state);
    }
    return result.incident;
  }

  respondCheckin(
    incidentId: string,
    response: 'safe' | 'need_help' | 'timeout',
    actorId: string,
    actorName: string,
    note?: string,
  ): SafetyIncidentRecord | null {
    const target = this.state().incidents.find((i) => i.id === incidentId);
    if (!target) return null;
    const now = new Date().toISOString();

    if (response === 'safe' && (target.status === 'warning' || target.status === 'countdown')) {
      const updated: SafetyIncidentRecord = {
        ...target,
        status: 'resolved',
        resolvedBy: actorId,
        resolvedAt: now,
        resolutionNote: note?.trim() || 'Driver confirmed occupants safe during check-in',
        updatedAt: now,
      };
      this.update({
        ...this.state(),
        incidents: this.state().incidents.map((i) => (i.id === incidentId ? updated : i)),
        events: [
          ...this.state().events,
          {
            id: `sev-${crypto.randomUUID().slice(0, 8)}`,
            incidentId,
            actorId,
            actorName,
            kind: 'checkin_confirmed_safe',
            summary: updated.resolutionNote ?? 'Confirmed safe',
            createdAt: now,
          },
        ],
      });
      return updated;
    }

    const updated: SafetyIncidentRecord = {
      ...target,
      severity: 'sos',
      status: ['acknowledged', 'dispatched'].includes(target.status) ? target.status : 'sos_active',
      sosTriggeredAt: target.sosTriggeredAt ?? now,
      updatedAt: now,
    };
    this.update({
      ...this.state(),
      incidents: this.state().incidents.map((i) => (i.id === incidentId ? updated : i)),
      events: [
        ...this.state().events,
        {
          id: `sev-${crypto.randomUUID().slice(0, 8)}`,
          incidentId,
          actorId,
          actorName,
          kind: response === 'timeout' ? 'checkin_timeout_sos' : 'manual_sos_triggered',
          summary:
            response === 'timeout'
              ? 'Check-in countdown expired — SOS automatically escalated to administrators.'
              : 'Driver or occupant requested urgent SOS assistance.',
          createdAt: now,
        },
      ],
      alerts: [
        {
          id: `sal-${crypto.randomUUID().slice(0, 8)}`,
          incidentId,
          recipientRole: 'admin',
          recipientUserId: null,
          severity: 'sos',
          title: `SOS Escalated: ${target.driverName}`,
          message: target.summary,
          channel: 'both',
          acknowledgedAt: null,
          createdAt: now,
        },
        ...this.state().alerts,
      ],
    });
    return updated;
  }

  transitionIncident(params: {
    incidentId: string;
    nextStatus: SafetyIncidentStatus;
    actorId: string;
    actorName: string;
    note?: string;
  }): void {
    this.update(applyAdminTransition(this.state(), params));
  }

  getEventsFor(incidentId: string): SafetyIncidentEvent[] {
    return this.state().events.filter((e) => e.incidentId === incidentId);
  }

  clearSimulations(): void {
    const simIds = new Set(this.state().incidents.filter((i) => i.isSimulation).map((i) => i.id));
    if (simIds.size === 0) return;
    this.update({
      ...this.state(),
      incidents: this.state().incidents.filter((i) => !simIds.has(i.id)),
      events: this.state().events.filter((e) => !simIds.has(e.incidentId)),
      alerts: this.state().alerts.filter((a) => !simIds.has(a.incidentId)),
    });
  }

  reset(): void {
    this.update(createInitialSafetyState());
  }

  private update(next: DemoSafetyState): void {
    this.state.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in private/test environments
    }
  }

  private load(): DemoSafetyState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoSafetyState;
        if (parsed && Array.isArray(parsed.incidents)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to initial state
    }
    return createInitialSafetyState();
  }
}
