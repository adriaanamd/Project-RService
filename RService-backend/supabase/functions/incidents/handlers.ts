import { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';
import { SAFETY_THRESHOLDS } from '../_shared/safety-agent/config.ts';
import { evaluateSafetyTelemetry } from '../_shared/safety-agent/policy.ts';
import type { HeuristicDecision, TelemetrySample } from '../_shared/safety-agent/types.ts';

export interface RingEvaluationResult {
  decision: HeuristicDecision;
  driverSamples: TelemetrySample[];
  cohortTracks: TelemetrySample[][];
  manifest: { driver: number; students: number; teachers: number; total: number };
}

export async function resolveDriverIdForUser(
  service: SupabaseClient,
  userId: string,
  role: string,
  requestedDriverId?: string,
): Promise<string | null> {
  if (role === 'driver') return userId;
  if (role === 'admin' && requestedDriverId) return requestedDriverId;
  if (role === 'student') {
    const { data } = await service
      .from('students')
      .select('driver_id')
      .eq('user_id', userId)
      .single();
    return (data?.driver_id as string | null) ?? null;
  }
  return null;
}

export async function loadManifestForDriver(
  service: SupabaseClient,
  driverId: string,
): Promise<{ driver: number; students: number; teachers: number; total: number }> {
  const [{ data: drv }, { count: assignedCount }] = await Promise.all([
    service
      .from('drivers')
      .select('chaperone_count, onboard_students_override')
      .eq('user_id', driverId)
      .single(),
    service
      .from('students')
      .select('user_id', { count: 'exact', head: true })
      .eq('driver_id', driverId)
      .eq('is_absent_today', false),
  ]);

  const students =
    typeof drv?.onboard_students_override === 'number'
      ? drv.onboard_students_override
      : assignedCount ?? 0;
  const teachers = typeof drv?.chaperone_count === 'number' ? drv.chaperone_count : 0;
  return { driver: 1, students, teachers, total: 1 + students + teachers };
}

export async function evaluateDriverRing(
  service: SupabaseClient,
  driverId: string,
  manualSos = false,
): Promise<RingEvaluationResult> {
  const sinceIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const [{ data: rows }, manifest] = await Promise.all([
    service
      .from('telemetry_ring_samples')
      .select('reporter_user_id, reporter_role, lat, lng, accuracy_m, speed_mps, heading_deg, accel_mps2, recorded_at, source, device_platform')
      .eq('driver_id', driverId)
      .gte('recorded_at', sinceIso)
      .order('recorded_at', { ascending: true })
      .limit(250),
    loadManifestForDriver(service, driverId),
  ]);

  const byUser = new Map<string, TelemetrySample[]>();
  for (const r of (rows ?? []) as Array<Record<string, unknown>>) {
    const uid = String(r['reporter_user_id']);
    const list = byUser.get(uid) ?? [];
    list.push({
      userId: uid,
      role: (r['reporter_role'] as TelemetrySample['role']) ?? 'student',
      lat: Number(r['lat']),
      lng: Number(r['lng']),
      accuracyM: r['accuracy_m'] != null ? Number(r['accuracy_m']) : null,
      speedMps: r['speed_mps'] != null ? Number(r['speed_mps']) : null,
      headingDeg: r['heading_deg'] != null ? Number(r['heading_deg']) : null,
      accelMps2: r['accel_mps2'] != null ? Number(r['accel_mps2']) : null,
      recordedAt: String(r['recorded_at']),
      source: (r['source'] as TelemetrySample['source']) ?? 'gps',
      devicePlatform: String(r['device_platform'] ?? 'unknown'),
    });
    byUser.set(uid, list);
  }

  const driverSamples = byUser.get(driverId) ?? [];
  const cohortTracks: TelemetrySample[][] = [];
  for (const [uid, list] of byUser.entries()) {
    if (uid !== driverId) cohortTracks.push(list);
  }

  const decision = evaluateSafetyTelemetry({
    driverId,
    driverSamples,
    cohortTracks,
    manifest,
    manualSos,
  });

  return { decision, driverSamples, cohortTracks, manifest };
}

export async function persistDecisionIfAlerting(
  service: SupabaseClient,
  params: {
    driverId: string;
    reportedByUserId: string;
    decision: HeuristicDecision;
    driverSamples: TelemetrySample[];
    manifest: { driver: number; students: number; teachers: number; total: number };
    isSimulation?: boolean;
  },
) {
  const { decision, driverSamples } = params;
  if (!decision.shouldWarnAdmin || !decision.primaryType || decision.severity === 'normal') {
    return null;
  }

  const latest = driverSamples[driverSamples.length - 1];
  const lat = latest?.lat ?? 14.8386;
  const lng = latest?.lng ?? 120.2828;
  const speedKmh = latest?.speedMps != null ? Number((latest.speedMps * 3.6).toFixed(1)) : null;
  const heading = latest?.headingDeg ?? null;
  const checkinDeadlineAt = decision.shouldStartCheckinCountdown
    ? new Date(Date.now() + SAFETY_THRESHOLDS.checkinCountdownSec * 1000).toISOString()
    : null;

  const snapshot = driverSamples.slice(-40).map((s) => ({
    recordedAt: s.recordedAt,
    lat: s.lat,
    lng: s.lng,
    speedKmh: s.speedMps != null ? Number((s.speedMps * 3.6).toFixed(1)) : 0,
    headingDeg: s.headingDeg ?? null,
    accelMps2: s.accelMps2 ?? null,
  }));

  const { data: incident, error } = await service.rpc('upsert_safety_incident', {
    p_driver_id: params.driverId,
    p_reported_by_user_id: params.reportedByUserId,
    p_dedup_key: decision.dedupKey,
    p_incident_type: decision.primaryType,
    p_severity: decision.severity,
    p_status: decision.recommendedStatus === 'monitoring' ? 'warning' : decision.recommendedStatus,
    p_risk_score: decision.riskScore,
    p_confidence: decision.confidence,
    p_braking_only_capped: decision.brakingOnlyCapped,
    p_summary: decision.summary,
    p_lat: lat,
    p_lng: lng,
    p_speed_kmh: speedKmh,
    p_heading: heading,
    p_occupant_driver_count: decision.cohortSummary.estimatedOccupants.driver,
    p_occupant_student_count: decision.cohortSummary.estimatedOccupants.students,
    p_occupant_teacher_count: decision.cohortSummary.estimatedOccupants.teachers,
    p_corridor_context: decision.corridorContext,
    p_evidence: decision.signals,
    p_telemetry_snapshot: snapshot,
    p_cohort_summary: decision.cohortSummary,
    p_source_platform: latest?.devicePlatform ?? 'gps_heuristic',
    p_is_simulation: Boolean(params.isSimulation),
    p_checkin_deadline_at: checkinDeadlineAt,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (incident && decision.shouldStartCheckinCountdown && checkinDeadlineAt) {
    await service.from('safety_checkins').insert({
      incident_id: (incident as Record<string, unknown>)['id'],
      driver_id: params.driverId,
      target_user_id: params.driverId,
      response: 'pending',
      deadline_at: checkinDeadlineAt,
    });
  }

  return incident as Record<string, unknown>;
}
