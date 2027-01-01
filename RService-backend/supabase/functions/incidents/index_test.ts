import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { enforceBrakingWarningInvariant, evaluateSafetyTelemetry } from '../_shared/safety-agent/policy.ts';
import { canTransitionStatus } from '../_shared/safety-agent/lifecycle.ts';
import { mapSafetyIncidentRow } from './mappers.ts';
import { validateTelemetrySample } from './validators.ts';
import type { TelemetrySample } from '../_shared/safety-agent/types.ts';

function buildSeries(
  userId: string,
  role: 'driver' | 'student' | 'teacher',
  points: Array<{ dt: number; speedKmh: number; heading: number; lat?: number; lng?: number }>,
): TelemetrySample[] {
  const start = Date.parse('2027-01-01T07:00:00.000Z');
  return points.map((p, idx) => ({
    userId,
    role,
    lat: p.lat ?? 14.9012 + idx * 0.0002,
    lng: p.lng ?? 120.4565 + idx * 0.00015,
    speedMps: p.speedKmh / 3.6,
    headingDeg: p.heading,
    accuracyM: 8,
    recordedAt: new Date(start + p.dt * 1000).toISOString(),
    devicePlatform: 'android',
    source: 'gps',
  }));
}

Deno.test('sudden braking alone stays warning-only even with severe deceleration and 17 occupants', () => {
  const driver = buildSeries('d1', 'driver', [
    { dt: 0, speedKmh: 90, heading: 22 },
    { dt: 1, speedKmh: 62, heading: 22 },
    { dt: 2, speedKmh: 36, heading: 22 },
    { dt: 3, speedKmh: 15, heading: 22 },
  ]);
  const decision = evaluateSafetyTelemetry({
    driverId: 'd1',
    driverSamples: driver,
    manifest: { driver: 1, students: 15, teachers: 1, total: 17 },
    nowMs: Date.parse('2027-01-01T07:00:05.000Z'),
  });

  assertEquals(decision.severity, 'warning');
  assertEquals(decision.brakingOnlyCapped, true);
  assertEquals(decision.shouldTriggerSos, false);
  assertEquals(decision.shouldStartCheckinCountdown, false);
});

Deno.test('expressway rear-end collision with yaw spinout and standstill triggers SOS eligibility', () => {
  const driver = buildSeries('d1', 'driver', [
    { dt: 0, speedKmh: 85, heading: 20 },
    { dt: 2, speedKmh: 85, heading: 20 },
    { dt: 3, speedKmh: 112, heading: 24 },
    { dt: 4, speedKmh: 72, heading: 95 },
    { dt: 5, speedKmh: 38, heading: 12 },
    { dt: 6, speedKmh: 12, heading: 110 },
    { dt: 7, speedKmh: 0, heading: 125 },
    { dt: 22, speedKmh: 0, heading: 125 },
  ]);
  const decision = evaluateSafetyTelemetry({
    driverId: 'd1',
    driverSamples: driver,
    manifest: { driver: 1, students: 15, teachers: 1, total: 17 },
    nowMs: Date.parse('2027-01-01T07:00:25.000Z'),
  });

  assertEquals(decision.severity, 'sos');
  assertEquals(decision.brakingOnlyCapped, false);
  assertEquals(decision.cohortSummary.estimatedOccupants.total, 17);
});

Deno.test('validateTelemetrySample rejects out-of-range coordinates', () => {
  const bad = validateTelemetrySample({ lat: 120, lng: 120.4 }, 'u1', 'driver');
  assertEquals(Boolean(bad.error), true);
});

Deno.test('enforceBrakingWarningInvariant caps braking-only scores below SOS threshold', () => {
  const result = enforceBrakingWarningInvariant(
    [
      {
        type: 'sudden_braking',
        category: 'braking',
        scoreContribution: 95,
        confidence: 0.9,
        measuredValue: -7.1,
        thresholdValue: -3.4,
        unit: 'm/s²',
        label: 'Severe Braking',
        reason: 'Test',
        canEscalateToSos: false,
        timestamp: '2027-01-01T07:00:00.000Z',
      },
    ],
    95,
  );
  assertEquals(result.brakingOnlyCapped, true);
  assertEquals(result.cappedScore, 69);
});

Deno.test('mapSafetyIncidentRow redacts coordinates and evidence for parent role', () => {
  const mapped = mapSafetyIncidentRow(
    {
      id: 'inc-1',
      driver_id: 'd1',
      severity: 'sos',
      status: 'sos_active',
      summary: 'Sensitive raw detail',
      lat: 14.9,
      lng: 120.45,
      corridor_context: { corridorName: 'SCTEX' },
      detected_at: '2027-01-01T07:00:00.000Z',
    },
    new Map([['d1', 'Juan Dela Cruz']]),
    'parent',
  );
  assertEquals('lat' in mapped, false);
  assertEquals('evidence' in mapped, false);
  assertEquals(canTransitionStatus('resolved', 'sos_active'), false);
});

Deno.test('rear-end collision on a tertiary road (28 km/h) triggers SOS without expressway context', () => {
  const driver = buildSeries('d1', 'driver', [
    { dt: 0, speedKmh: 28, heading: 56, lat: 14.8255, lng: 120.2874 },
    { dt: 2, speedKmh: 28, heading: 56, lat: 14.8256, lng: 120.2876 },
    { dt: 3, speedKmh: 50, heading: 62, lat: 14.8258, lng: 120.2878 },
    { dt: 4, speedKmh: 26, heading: 142, lat: 14.8259, lng: 120.2882 },
    { dt: 5, speedKmh: 12, heading: 30, lat: 14.8262, lng: 120.2886 },
    { dt: 6, speedKmh: 0, heading: 165, lat: 14.8263, lng: 120.2889 },
    { dt: 19, speedKmh: 0, heading: 165, lat: 14.8263, lng: 120.2889 },
  ]);
  const decision = evaluateSafetyTelemetry({
    driverId: 'd1',
    driverSamples: driver,
    manifest: { driver: 1, students: 15, teachers: 1, total: 17 },
    nowMs: Date.parse('2027-01-01T07:00:21.000Z'),
    checkinTimedOut: true,
  });

  assertEquals(decision.corridorContext.onExpressway, false);
  assertEquals(decision.corridorContext.roadClass, 'tertiary');
  assertEquals(decision.severity, 'sos');
  assertEquals(decision.shouldTriggerSos, true);
});
