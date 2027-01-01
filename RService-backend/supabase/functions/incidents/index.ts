import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAdminUser,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';
import { canTransitionStatus } from '../_shared/safety-agent/lifecycle.ts';
import type { SafetyIncidentStatus } from '../_shared/safety-agent/types.ts';
import {
  evaluateDriverRing,
  loadManifestForDriver,
  persistDecisionIfAlerting,
  resolveDriverIdForUser,
} from './handlers.ts';
import { mapSafetyEventRow, mapSafetyIncidentRow } from './mappers.ts';
import {
  CheckinBody,
  isValidIncidentStatus,
  ManifestBody,
  ManualSosBody,
  TelemetryBatchBody,
  TelemetryIngestBody,
  TransitionBody,
  validateTelemetrySample,
} from './validators.ts';

const MAX_BATCH_SAMPLES = 250;

export async function handleIncidentsRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  try {
    const service = createServiceClient();
    const user = await requireAuthenticatedUser(req, service);
    const userClient = createUserClient(req);
    if (!user || !userClient) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const { data: prof } = await userClient
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single();
    const role = String(prof?.role ?? 'student') as 'driver' | 'student' | 'teacher' | 'admin' | 'parent';
    const subPath = getSubPath(req, 'incidents');

    // GET /incidents — role-scoped list of safety incidents
    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const statusFilter = new URL(req.url).searchParams.get('status');
      let query = userClient
        .from('safety_incidents')
        .select('*')
        .order('detected_at', { ascending: false })
        .limit(100);
      if (statusFilter && isValidIncidentStatus(statusFilter)) {
        query = query.eq('status', statusFilter);
      }
      const { data: rows, error } = await query;
      if (error) return jsonResponse({ error: error.message }, 400, origin);

      const driverIds = [...new Set(((rows ?? []) as Array<Record<string, unknown>>).map((r) => String(r['driver_id'])))];
      const nameMap = new Map<string, string>();
      if (driverIds.length > 0) {
        const { data: drvProfiles } = await service
          .from('profiles')
          .select('id, full_name')
          .in('id', driverIds);
        for (const p of drvProfiles ?? []) {
          nameMap.set(String(p.id), String(p.full_name));
        }
      }

      const incidents = ((rows ?? []) as Array<Record<string, unknown>>).map((row) =>
        mapSafetyIncidentRow(row, nameMap, role),
      );
      return jsonResponse({ incidents }, 200, origin);
    }

    // POST /incidents/telemetry — ingest single position sample & run heuristic agent
    if (req.method === 'POST' && subPath === '/telemetry') {
      const body = await parseJsonBody<TelemetryIngestBody>(req);
      const driverId = await resolveDriverIdForUser(service, user.id, role, body.driverId);
      if (!driverId) {
        return jsonResponse({ error: 'No active shuttle assigned for telemetry ingestion' }, 400, origin);
      }
      const { sample, error } = validateTelemetrySample(body, user.id, role === 'parent' ? 'student' : role);
      if (error || !sample) return jsonResponse({ error: error ?? 'Invalid sample' }, 400, origin);

      const { error: insertErr } = await service.from('telemetry_ring_samples').insert({
        driver_id: driverId,
        reporter_user_id: user.id,
        reporter_role: sample.role === 'teacher' ? 'driver' : sample.role,
        lat: sample.lat,
        lng: sample.lng,
        accuracy_m: sample.accuracyM,
        speed_mps: sample.speedMps,
        heading_deg: sample.headingDeg,
        accel_mps2: sample.accelMps2,
        source: sample.source,
        device_platform: sample.devicePlatform,
        recorded_at: sample.recordedAt,
      });
      if (insertErr) return jsonResponse({ error: insertErr.message }, 400, origin);

      const evaluation = await evaluateDriverRing(service, driverId);
      const incidentRow = await persistDecisionIfAlerting(service, {
        driverId,
        reportedByUserId: user.id,
        decision: evaluation.decision,
        driverSamples: evaluation.driverSamples,
        manifest: evaluation.manifest,
      });

      return jsonResponse(
        {
          decision: evaluation.decision,
          incidentId: incidentRow ? String(incidentRow['id']) : null,
        },
        200,
        origin,
      );
    }

    // POST /incidents/telemetry/batch — offline-first bulk telemetry flush (max 250 samples)
    if (req.method === 'POST' && subPath === '/telemetry/batch') {
      const body = await parseJsonBody<TelemetryBatchBody>(req);
      const rawSamples = Array.isArray(body.samples) ? body.samples : [];
      if (rawSamples.length === 0 || rawSamples.length > MAX_BATCH_SAMPLES) {
        return jsonResponse({ error: `samples must contain 1 to ${MAX_BATCH_SAMPLES} points` }, 400, origin);
      }
      const driverId = await resolveDriverIdForUser(service, user.id, role, body.driverId);
      if (!driverId) {
        return jsonResponse({ error: 'No active shuttle assigned for batch sync' }, 400, origin);
      }

      const rowsToInsert = [];
      for (const raw of rawSamples) {
        const { sample, error } = validateTelemetrySample(raw, user.id, role === 'parent' ? 'student' : role);
        if (error || !sample) return jsonResponse({ error: error ?? 'Invalid sample in batch' }, 400, origin);
        rowsToInsert.push({
          driver_id: driverId,
          reporter_user_id: user.id,
          reporter_role: sample.role === 'teacher' ? 'driver' : sample.role,
          lat: sample.lat,
          lng: sample.lng,
          accuracy_m: sample.accuracyM,
          speed_mps: sample.speedMps,
          heading_deg: sample.headingDeg,
          accel_mps2: sample.accelMps2,
          source: sample.source,
          device_platform: sample.devicePlatform,
          recorded_at: sample.recordedAt,
        });
      }

      const { error: insertErr } = await service.from('telemetry_ring_samples').insert(rowsToInsert);
      if (insertErr) return jsonResponse({ error: insertErr.message }, 400, origin);

      const evaluation = await evaluateDriverRing(service, driverId);
      const incidentRow = await persistDecisionIfAlerting(service, {
        driverId,
        reportedByUserId: user.id,
        decision: evaluation.decision,
        driverSamples: evaluation.driverSamples,
        manifest: evaluation.manifest,
      });

      return jsonResponse(
        {
          syncedCount: rowsToInsert.length,
          decision: evaluation.decision,
          incidentId: incidentRow ? String(incidentRow['id']) : null,
        },
        200,
        origin,
      );
    }

    // POST /incidents/sos — immediate manual SOS trigger (platform-agnostic)
    if (req.method === 'POST' && subPath === '/sos') {
      const body = await parseJsonBody<ManualSosBody>(req);
      const driverId = await resolveDriverIdForUser(service, user.id, role, body.driverId);
      if (!driverId) {
        return jsonResponse({ error: 'Unable to determine shuttle for manual SOS' }, 400, origin);
      }

      const evaluation = await evaluateDriverRing(service, driverId, true);
      if (typeof body.teacherCount === 'number' && body.teacherCount >= 0) {
        evaluation.manifest.teachers = Math.max(evaluation.manifest.teachers, body.teacherCount);
        evaluation.decision.cohortSummary.estimatedOccupants.teachers = evaluation.manifest.teachers;
      }
      if (typeof body.studentCount === 'number' && body.studentCount >= 0) {
        evaluation.manifest.students = Math.max(evaluation.manifest.students, body.studentCount);
        evaluation.decision.cohortSummary.estimatedOccupants.students = evaluation.manifest.students;
      }
      evaluation.decision.cohortSummary.estimatedOccupants.total =
        evaluation.decision.cohortSummary.estimatedOccupants.driver +
        evaluation.decision.cohortSummary.estimatedOccupants.students +
        evaluation.decision.cohortSummary.estimatedOccupants.teachers;
      if (body.note?.trim()) {
        evaluation.decision.summary = `${evaluation.decision.summary} Note: ${body.note.trim().slice(0, 240)}`;
      }
      if (typeof body.lat === 'number' && typeof body.lng === 'number' && evaluation.driverSamples.length === 0) {
        evaluation.driverSamples.push({
          userId: driverId,
          role: 'driver',
          lat: body.lat,
          lng: body.lng,
          recordedAt: new Date().toISOString(),
          source: 'gps',
        });
      }

      const incidentRow = await persistDecisionIfAlerting(service, {
        driverId,
        reportedByUserId: user.id,
        decision: evaluation.decision,
        driverSamples: evaluation.driverSamples,
        manifest: evaluation.manifest,
      });

      return jsonResponse({ incident: incidentRow, decision: evaluation.decision }, 201, origin);
    }

    // PATCH /incidents/manifest — update driver's onboard teacher/student headcount
    if (req.method === 'PATCH' && subPath === '/manifest') {
      const body = await parseJsonBody<ManifestBody>(req);
      const driverId = role === 'admin' && body.driverId ? body.driverId : role === 'driver' ? user.id : null;
      if (!driverId) return jsonResponse({ error: 'Forbidden' }, 403, origin);

      const updates: Record<string, unknown> = {};
      if (typeof body.chaperoneCount === 'number') {
        updates['chaperone_count'] = Math.max(0, Math.min(10, Math.round(body.chaperoneCount)));
      }
      if (body.onboardStudentsOverride === null) {
        updates['onboard_students_override'] = null;
      } else if (typeof body.onboardStudentsOverride === 'number') {
        updates['onboard_students_override'] = Math.max(0, Math.min(60, Math.round(body.onboardStudentsOverride)));
      }

      const { error } = await service.from('drivers').update(updates).eq('user_id', driverId);
      if (error) return jsonResponse({ error: error.message }, 400, origin);

      const manifest = await loadManifestForDriver(service, driverId);
      return jsonResponse({ manifest }, 200, origin);
    }

    // POST /incidents/scan — admin-triggered sweep across active shuttles + TTL purge
    if (req.method === 'POST' && subPath === '/scan') {
      const admin = await requireAdminUser(req, service);
      if (!admin) return jsonResponse({ error: 'Forbidden: admin access required' }, 403, origin);

      const { data: purged } = await service.rpc('purge_expired_telemetry_samples');
      const { data: activeDrivers } = await service
        .from('drivers')
        .select('user_id')
        .eq('is_sharing_location', true);

      const flaggedIds: string[] = [];
      for (const drv of activeDrivers ?? []) {
        const driverId = String(drv.user_id);
        const evaluation = await evaluateDriverRing(service, driverId);
        const row = await persistDecisionIfAlerting(service, {
          driverId,
          reportedByUserId: admin.id,
          decision: evaluation.decision,
          driverSamples: evaluation.driverSamples,
          manifest: evaluation.manifest,
        });
        if (row) flaggedIds.push(String(row['id']));
      }
      return jsonResponse({ purgedSamples: purged ?? 0, flaggedIncidentIds: flaggedIds }, 200, origin);
    }

    // Match /:id, /:id/checkin, /:id/transition
    const detailMatch = subPath.match(/^\/([0-9a-f-]{8,64})(?:\/(checkin|transition))?$/i);
    if (detailMatch) {
      const incidentId = detailMatch[1];
      const action = detailMatch[2];

      if (req.method === 'GET' && !action) {
        const { data: row, error } = await userClient
          .from('safety_incidents')
          .select('*')
          .eq('id', incidentId)
          .single();
        if (error || !row) return jsonResponse({ error: 'Incident not found' }, 404, origin);

        const { data: events } = await userClient
          .from('safety_incident_events')
          .select('*')
          .eq('incident_id', incidentId)
          .order('created_at', { ascending: true });

        const { data: drvProf } = await service
          .from('profiles')
          .select('id, full_name')
          .eq('id', row.driver_id)
          .single();
        const nameMap = new Map<string, string>();
        if (drvProf) nameMap.set(String(drvProf.id), String(drvProf.full_name));

        return jsonResponse(
          {
            incident: mapSafetyIncidentRow(row as Record<string, unknown>, nameMap, role),
            events: ((events ?? []) as Array<Record<string, unknown>>).map(mapSafetyEventRow),
          },
          200,
          origin,
        );
      }

      if (req.method === 'POST' && action === 'checkin') {
        const body = await parseJsonBody<CheckinBody>(req);
        if (!body.response || !['safe', 'need_help', 'timeout'].includes(body.response)) {
          return jsonResponse({ error: 'response must be safe, need_help, or timeout' }, 400, origin);
        }
        const { data, error } = await userClient.rpc('respond_safety_checkin', {
          p_incident_id: incidentId,
          p_response: body.response,
          p_note: body.note ?? null,
        });
        if (error) return jsonResponse({ error: error.message }, 400, origin);
        return jsonResponse({ incident: data }, 200, origin);
      }

      if (req.method === 'POST' && action === 'transition') {
        const admin = await requireAdminUser(req, service);
        if (!admin) return jsonResponse({ error: 'Forbidden: admin access required' }, 403, origin);
        const body = await parseJsonBody<TransitionBody>(req);
        if (!isValidIncidentStatus(body.status)) {
          return jsonResponse({ error: 'Invalid target status' }, 400, origin);
        }
        const { data: existing } = await userClient
          .from('safety_incidents')
          .select('status')
          .eq('id', incidentId)
          .single();
        if (!existing) return jsonResponse({ error: 'Incident not found' }, 404, origin);
        if (!canTransitionStatus(existing.status as SafetyIncidentStatus, body.status)) {
          return jsonResponse(
            { error: `Invalid transition from ${existing.status} to ${body.status}` },
            409,
            origin,
          );
        }

        const { data, error } = await userClient.rpc('transition_safety_incident', {
          p_incident_id: incidentId,
          p_next_status: body.status,
          p_note: body.note ?? null,
        });
        if (error) return jsonResponse({ error: error.message }, 400, origin);
        return jsonResponse({ incident: data }, 200, origin);
      }
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleIncidentsRequest);
}
