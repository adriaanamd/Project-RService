import {
  HeuristicDecision,
  SafetyAlertRecord,
  SafetyEventKind,
  SafetyIncidentEvent,
  SafetyIncidentRecord,
  SafetyIncidentStatus,
  SafetyStats,
  TelemetrySample,
} from '../safety/safety.model';
import { canTransitionSafetyStatus } from '../safety/safety-policy';

export interface DemoSafetyState {
  incidents: SafetyIncidentRecord[];
  events: SafetyIncidentEvent[];
  alerts: SafetyAlertRecord[];
  manifestByDriver: Record<string, { teachers: number; studentsOverride: number | null }>;
}

export function createInitialSafetyState(): DemoSafetyState {
  return {
    incidents: [],
    events: [],
    alerts: [],
    manifestByDriver: {
      'u-driver-1': { teachers: 1, studentsOverride: 15 },
    },
  };
}

export function computeDemoSafetyStats(incidents: ReadonlyArray<SafetyIncidentRecord>): SafetyStats {
  const todayStr = new Date().toISOString().slice(0, 10);
  const activeSosItems = incidents.filter(
    (i) => i.severity === 'sos' && ['sos_active', 'acknowledged', 'dispatched'].includes(i.status),
  );
  return {
    activeSos: activeSosItems.length,
    unacknowledgedSos: incidents.filter((i) => i.severity === 'sos' && i.status === 'sos_active').length,
    activeWarnings: incidents.filter(
      (i) => i.severity === 'warning' && ['warning', 'countdown'].includes(i.status),
    ).length,
    pendingCheckins: incidents.filter((i) => i.status === 'countdown').length,
    resolvedToday: incidents.filter(
      (i) =>
        ['resolved', 'false_alarm'].includes(i.status) &&
        (i.resolvedAt ?? '').slice(0, 10) === todayStr,
    ).length,
    occupantsAtRisk: activeSosItems.reduce((sum, i) => sum + i.occupants.total, 0),
  };
}

export function applyAdminTransition(
  state: DemoSafetyState,
  params: { incidentId: string; nextStatus: SafetyIncidentStatus; actorId: string; actorName: string; note?: string },
): DemoSafetyState {
  const target = state.incidents.find((i) => i.id === params.incidentId);
  if (!target) throw new Error('Safety incident not found');
  if (!canTransitionSafetyStatus(target.status, params.nextStatus)) {
    throw new Error(`Invalid transition from ${target.status} to ${params.nextStatus}`);
  }

  const now = new Date().toISOString();
  const isEscalation = params.nextStatus === 'sos_active';
  const isAck = params.nextStatus === 'acknowledged' || params.nextStatus === 'dispatched';
  const isDone = params.nextStatus === 'resolved' || params.nextStatus === 'false_alarm';

  const updated: SafetyIncidentRecord = {
    ...target,
    status: params.nextStatus,
    severity: isEscalation ? 'sos' : target.severity,
    brakingOnlyCapped: isEscalation ? false : target.brakingOnlyCapped,
    sosTriggeredAt: isEscalation ? (target.sosTriggeredAt ?? now) : target.sosTriggeredAt,
    acknowledgedBy: isAck ? (target.acknowledgedBy ?? params.actorId) : target.acknowledgedBy,
    acknowledgedAt: isAck ? (target.acknowledgedAt ?? now) : target.acknowledgedAt,
    dispatchedAt: params.nextStatus === 'dispatched' ? (target.dispatchedAt ?? now) : target.dispatchedAt,
    resolvedBy: isDone ? params.actorId : target.resolvedBy,
    resolvedAt: isDone ? now : target.resolvedAt,
    resolutionNote: isDone ? (params.note?.trim() || target.resolutionNote) : target.resolutionNote,
    updatedAt: now,
  };

  const kindMap: Record<SafetyIncidentStatus, SafetyEventKind> = {
    warning: 'score_updated',
    countdown: 'checkin_prompted',
    sos_active: 'admin_escalated',
    acknowledged: 'admin_acknowledged',
    dispatched: 'admin_dispatched',
    resolved: 'admin_resolved',
    false_alarm: 'admin_false_alarm',
  };

  const event: SafetyIncidentEvent = {
    id: `sev-${crypto.randomUUID().slice(0, 8)}`,
    incidentId: target.id,
    actorId: params.actorId,
    actorName: params.actorName,
    kind: kindMap[params.nextStatus],
    summary: params.note?.trim() || `Status updated to ${params.nextStatus.replace('_', ' ')}.`,
    createdAt: now,
  };

  const alerts = state.alerts.map((a) =>
    a.incidentId === target.id && a.recipientRole === 'admin' && (isAck || isDone)
      ? { ...a, acknowledgedAt: a.acknowledgedAt ?? now }
      : a,
  );

  return {
    ...state,
    incidents: state.incidents.map((i) => (i.id === target.id ? updated : i)),
    events: [...state.events, event],
    alerts,
  };
}

export function upsertDemoDecisionIncident(
  state: DemoSafetyState,
  params: {
    driverId: string;
    driverName: string;
    reportedByUserId: string | null;
    decision: HeuristicDecision;
    driverSamples: ReadonlyArray<TelemetrySample>;
    isSimulation?: boolean;
  },
): { state: DemoSafetyState; incident: SafetyIncidentRecord | null } {
  const { decision } = params;
  if (!decision.shouldWarnAdmin || !decision.primaryType || decision.severity === 'normal') {
    return { state, incident: null };
  }

  const now = new Date().toISOString();
  const latest = params.driverSamples[params.driverSamples.length - 1];
  const snapshot = params.driverSamples.slice(-40).map((s) => ({
    recordedAt: s.recordedAt,
    lat: s.lat,
    lng: s.lng,
    speedKmh: s.speedMps != null ? Number((s.speedMps * 3.6).toFixed(1)) : 0,
    headingDeg: s.headingDeg ?? null,
    accelMps2: s.accelMps2 ?? null,
  }));

  const activeStatuses: SafetyIncidentStatus[] = [
    'warning',
    'countdown',
    'sos_active',
    'acknowledged',
    'dispatched',
  ];
  const existing = state.incidents.find(
    (i) =>
      i.driverId === params.driverId &&
      activeStatuses.includes(i.status) &&
      i.isSimulation === Boolean(params.isSimulation) &&
      (i.incidentType === decision.primaryType || (decision.severity === 'sos' && i.severity === 'sos')),
  );

  const deadlineIso = decision.shouldStartCheckinCountdown
    ? new Date(Date.now() + decision.checkinCountdownSec * 1000).toISOString()
    : null;

  if (existing) {
    const mergedSeverity =
      existing.brakingOnlyCapped && existing.incidentType === 'sudden_braking' && decision.brakingOnlyCapped
        ? 'warning'
        : decision.severity === 'sos' || existing.severity === 'sos'
          ? 'sos'
          : 'warning';
    const updated: SafetyIncidentRecord = {
      ...existing,
      severity: mergedSeverity,
      riskScore: decision.riskScore,
      peakRiskScore: Math.max(existing.peakRiskScore, decision.riskScore),
      confidence: Math.max(existing.confidence, decision.confidence),
      brakingOnlyCapped: decision.brakingOnlyCapped,
      summary: decision.summary,
      lat: latest?.lat ?? existing.lat,
      lng: latest?.lng ?? existing.lng,
      speedKmh: latest?.speedMps != null ? Number((latest.speedMps * 3.6).toFixed(1)) : existing.speedKmh,
      heading: latest?.headingDeg ?? existing.heading,
      occupants: {
        driver: Math.max(existing.occupants.driver, decision.cohortSummary.estimatedOccupants.driver),
        students: Math.max(existing.occupants.students, decision.cohortSummary.estimatedOccupants.students),
        teachers: Math.max(existing.occupants.teachers, decision.cohortSummary.estimatedOccupants.teachers),
        total: Math.max(existing.occupants.total, decision.cohortSummary.estimatedOccupants.total),
      },
      corridorContext: decision.corridorContext,
      evidence: decision.signals,
      telemetrySnapshot: snapshot,
      cohortSummary: decision.cohortSummary,
      checkinDeadlineAt: existing.checkinDeadlineAt ?? deadlineIso,
      sosTriggeredAt:
        existing.sosTriggeredAt ??
        (mergedSeverity === 'sos' && decision.shouldTriggerSos ? now : null),
      updatedAt: now,
    };
    const event: SafetyIncidentEvent = {
      id: `sev-${crypto.randomUUID().slice(0, 8)}`,
      incidentId: existing.id,
      actorId: params.reportedByUserId,
      actorName: 'Heuristic Safety Agent',
      kind: 'score_updated',
      summary: decision.summary,
      createdAt: now,
    };
    return {
      incident: updated,
      state: {
        ...state,
        incidents: state.incidents.map((i) => (i.id === existing.id ? updated : i)),
        events: [...state.events, event],
      },
    };
  }

  const incidentId = `inc-${crypto.randomUUID().slice(0, 8)}`;
  const record: SafetyIncidentRecord = {
    id: incidentId,
    driverId: params.driverId,
    driverName: params.driverName,
    reportedByUserId: params.reportedByUserId,
    incidentType: decision.primaryType,
    severity: decision.severity,
    status: decision.recommendedStatus === 'monitoring' ? 'warning' : decision.recommendedStatus,
    riskScore: decision.riskScore,
    peakRiskScore: decision.riskScore,
    confidence: decision.confidence,
    brakingOnlyCapped: decision.brakingOnlyCapped,
    summary: decision.summary,
    lat: latest?.lat ?? 14.9012,
    lng: latest?.lng ?? 120.4565,
    speedKmh: latest?.speedMps != null ? Number((latest.speedMps * 3.6).toFixed(1)) : null,
    heading: latest?.headingDeg ?? null,
    occupants: decision.cohortSummary.estimatedOccupants,
    corridorContext: decision.corridorContext,
    evidence: decision.signals,
    telemetrySnapshot: snapshot,
    cohortSummary: decision.cohortSummary,
    sourcePlatform: latest?.devicePlatform ?? 'gps_heuristic',
    isSimulation: Boolean(params.isSimulation),
    checkinDeadlineAt: deadlineIso,
    sosTriggeredAt: decision.shouldTriggerSos ? now : null,
    acknowledgedBy: null,
    acknowledgedAt: null,
    dispatchedAt: null,
    resolvedBy: null,
    resolvedAt: null,
    resolutionNote: null,
    detectedAt: now,
    updatedAt: now,
  };

  const event: SafetyIncidentEvent = {
    id: `sev-${crypto.randomUUID().slice(0, 8)}`,
    incidentId,
    actorId: params.reportedByUserId,
    actorName: decision.primaryType === 'manual_sos' ? params.driverName : 'Heuristic Safety Agent',
    kind:
      decision.primaryType === 'manual_sos'
        ? 'manual_sos_triggered'
        : decision.brakingOnlyCapped
          ? 'braking_capped'
          : decision.shouldStartCheckinCountdown
            ? 'checkin_prompted'
            : 'detected',
    summary: decision.summary,
    createdAt: now,
  };

  const alert: SafetyAlertRecord = {
    id: `sal-${crypto.randomUUID().slice(0, 8)}`,
    incidentId,
    recipientRole: 'admin',
    recipientUserId: null,
    severity: decision.severity,
    title:
      decision.severity === 'sos'
        ? `SOS: ${params.driverName} — ${record.occupants.total} Occupants at Risk`
        : decision.brakingOnlyCapped
          ? `Braking Warning: ${params.driverName} (Warning Only)`
          : `Safety Warning: ${params.driverName}`,
    message: decision.summary,
    channel: decision.severity === 'sos' ? 'both' : 'in_app',
    acknowledgedAt: null,
    createdAt: now,
  };

  return {
    incident: record,
    state: {
      ...state,
      incidents: [record, ...state.incidents],
      events: [...state.events, event],
      alerts: [alert, ...state.alerts],
    },
  };
}
