import { buildParentSafeSummary } from '../_shared/safety-agent/lifecycle.ts';
import type { SafetyIncidentStatus } from '../_shared/safety-agent/types.ts';

export function mapSafetyIncidentRow(
  row: Record<string, unknown>,
  driverNameById: Map<string, string>,
  role: string,
) {
  const driverId = String(row['driver_id']);
  const driverName = driverNameById.get(driverId) ?? 'Shuttle Driver';
  const status = String(row['status']) as SafetyIncidentStatus;
  const corridor = (row['corridor_context'] as Record<string, unknown> | null) ?? {};

  // Data privacy: approved parents only receive a calm, non-identifying shuttle safety summary
  if (role === 'parent') {
    const safe = buildParentSafeSummary({
      status,
      corridorName: (corridor['corridorName'] as string | null) ?? null,
      driverName,
    });
    return {
      id: String(row['id']),
      driverId,
      driverName,
      severity: String(row['severity']),
      status,
      summary: safe?.message ?? 'Shuttle safety monitoring active.',
      title: safe?.title ?? 'Safety Update',
      corridorName: (corridor['corridorName'] as string | null) ?? null,
      detectedAt: String(row['detected_at']),
      resolvedAt: (row['resolved_at'] as string | null) ?? null,
    };
  }

  return {
    id: String(row['id']),
    driverId,
    driverName,
    reportedByUserId: (row['reported_by_user_id'] as string | null) ?? null,
    incidentType: String(row['incident_type']),
    severity: String(row['severity']),
    status,
    riskScore: Number(row['risk_score'] ?? 0),
    peakRiskScore: Number(row['peak_risk_score'] ?? 0),
    confidence: Number(row['confidence'] ?? 0),
    brakingOnlyCapped: Boolean(row['braking_only_capped']),
    summary: String(row['summary']),
    lat: Number(row['lat']),
    lng: Number(row['lng']),
    speedKmh: row['speed_kmh'] != null ? Number(row['speed_kmh']) : null,
    heading: row['heading'] != null ? Number(row['heading']) : null,
    occupants: {
      driver: Number(row['occupant_driver_count'] ?? 1),
      students: Number(row['occupant_student_count'] ?? 0),
      teachers: Number(row['occupant_teacher_count'] ?? 0),
      total: Number(row['occupant_total'] ?? 1),
    },
    corridorContext: corridor,
    evidence: (row['evidence'] as unknown[]) ?? [],
    telemetrySnapshot: (row['telemetry_snapshot'] as unknown[]) ?? [],
    cohortSummary: (row['cohort_summary'] as Record<string, unknown>) ?? {},
    sourcePlatform: String(row['source_platform'] ?? 'gps_heuristic'),
    isSimulation: Boolean(row['is_simulation']),
    checkinDeadlineAt: (row['checkin_deadline_at'] as string | null) ?? null,
    sosTriggeredAt: (row['sos_triggered_at'] as string | null) ?? null,
    acknowledgedBy: (row['acknowledged_by'] as string | null) ?? null,
    acknowledgedAt: (row['acknowledged_at'] as string | null) ?? null,
    dispatchedAt: (row['dispatched_at'] as string | null) ?? null,
    resolvedBy: (row['resolved_by'] as string | null) ?? null,
    resolvedAt: (row['resolved_at'] as string | null) ?? null,
    resolutionNote: (row['resolution_note'] as string | null) ?? null,
    detectedAt: String(row['detected_at']),
    updatedAt: String(row['updated_at']),
  };
}

export function mapSafetyEventRow(row: Record<string, unknown>) {
  return {
    id: String(row['id']),
    incidentId: String(row['incident_id']),
    actorId: (row['actor_id'] as string | null) ?? null,
    kind: String(row['kind']),
    summary: String(row['summary']),
    metadata: (row['metadata'] as Record<string, unknown>) ?? {},
    createdAt: String(row['created_at']),
  };
}
