import type { SafetyIncidentStatus, SafetySeverity } from './types.ts';

const ALLOWED_TRANSITIONS: Record<SafetyIncidentStatus, ReadonlyArray<SafetyIncidentStatus>> = {
  warning: ['countdown', 'sos_active', 'acknowledged', 'resolved', 'false_alarm'],
  countdown: ['sos_active', 'acknowledged', 'resolved', 'false_alarm'],
  sos_active: ['acknowledged', 'dispatched', 'resolved', 'false_alarm'],
  acknowledged: ['dispatched', 'resolved', 'false_alarm'],
  dispatched: ['resolved', 'false_alarm'],
  resolved: [],
  false_alarm: [],
};

export function canTransitionStatus(
  from: SafetyIncidentStatus,
  to: SafetyIncidentStatus,
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function buildAdminAlertCopy(params: {
  severity: SafetySeverity;
  driverName: string;
  corridorName: string | null;
  occupantTotal: number;
  studentCount: number;
  teacherCount: number;
  brakingOnlyCapped: boolean;
  summary: string;
}): { title: string; message: string; channel: 'in_app' | 'push' | 'both' } {
  const location = params.corridorName ?? 'active school route';

  if (params.severity === 'sos') {
    return {
      title: `SOS: ${params.driverName} — ${params.occupantTotal} Occupants at Risk`,
      message: `${location}: ${params.studentCount} students, ${params.teacherCount} teacher(s). ${params.summary}`,
      channel: 'both',
    };
  }

  if (params.brakingOnlyCapped) {
    return {
      title: `Braking Warning: ${params.driverName}`,
      message: `${location}: Sudden braking detected (warning only — no SOS triggered).`,
      channel: 'in_app',
    };
  }

  return {
    title: `Safety Warning: ${params.driverName}`,
    message: `${location}: ${params.summary}`,
    channel: 'in_app',
  };
}

export function buildParentSafeSummary(params: {
  status: SafetyIncidentStatus;
  corridorName: string | null;
  driverName: string;
}): { title: string; message: string } | null {
  if (!['sos_active', 'acknowledged', 'dispatched', 'resolved'].includes(params.status)) {
    return null;
  }
  const area = params.corridorName ?? 'the shuttle route';
  switch (params.status) {
    case 'sos_active':
      return {
        title: 'Urgent Safety Check In Progress',
        message: `RService coordinators received a high-priority alert for ${params.driverName}'s shuttle near ${area} and are actively responding.`,
      };
    case 'acknowledged':
      return {
        title: 'Coordinator Responding',
        message: `A school transport coordinator has acknowledged the alert for ${params.driverName}'s shuttle near ${area}.`,
      };
    case 'dispatched':
      return {
        title: 'Emergency Assistance Dispatched',
        message: `Support teams have been dispatched to ${params.driverName}'s shuttle near ${area}. Please await coordinator updates.`,
      };
    case 'resolved':
      return {
        title: 'Shuttle Safety Alert Resolved',
        message: `The safety alert for ${params.driverName}'s shuttle has been marked resolved by coordinators.`,
      };
    default:
      return null;
  }
}
