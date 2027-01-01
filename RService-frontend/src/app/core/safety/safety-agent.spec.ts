import { describe, expect, it } from 'vitest';
import {
  haversineDistanceM,
  pointToPolylineDistanceM,
  shortestAngleDeltaDeg,
} from './safety-kinematics';
import { enforceBrakingWarningInvariant, evaluateSafetyTelemetry } from './safety-policy';
import { buildSafetyScenarios } from './safety-scenarios';
import { TelemetrySample } from './safety.model';

describe('Heuristics-Based Safety Agent', () => {
  const scenarios = buildSafetyScenarios('driver-test');

  it('computes spherical distance, wrapped yaw delta, and polyline offset accurately', () => {
    const dist = haversineDistanceM(
      { lat: 14.9005, lng: 120.4558 },
      { lat: 14.9014, lng: 120.4558 },
    );
    expect(dist).toBeGreaterThan(95);
    expect(dist).toBeLessThan(105);

    expect(shortestAngleDeltaDeg(350, 10)).toBeCloseTo(20, 4);
    expect(shortestAngleDeltaDeg(10, 350)).toBeCloseTo(-20, 4);

    const offset = pointToPolylineDistanceM(
      { lat: 14.9009, lng: 120.4567 },
      [
        { lat: 14.9000, lng: 120.4558 },
        { lat: 14.9018, lng: 120.4558 },
      ],
    );
    expect(offset).toBeGreaterThan(90);
    expect(offset).toBeLessThan(105);
  });

  it('reports normal status during steady SCTEX school run', () => {
    const s = scenarios.find((x) => x.id === 'normal-run')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
    });
    expect(decision.severity).toBe('normal');
    expect(decision.shouldWarnAdmin).toBe(false);
    expect(decision.shouldTriggerSos).toBe(false);
    expect(decision.cohortSummary.appleIndependent).toBe(true);
    expect(decision.cohortSummary.estimatedOccupants.total).toBe(17);
  });

  it('enforces WARNING ONLY on sudden braking even with 17 co-moving devices on expressway', () => {
    const s = scenarios.find((x) => x.id === 'sudden-braking')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
    });
    expect(decision.severity).toBe('warning');
    expect(decision.primaryType).toBe('sudden_braking');
    expect(decision.brakingOnlyCapped).toBe(true);
    expect(decision.shouldWarnAdmin).toBe(true);
    expect(decision.shouldTriggerSos).toBe(false);
    expect(decision.shouldStartCheckinCountdown).toBe(false);
    expect(decision.riskScore).toBeLessThan(70);
  });

  it('enforces WARNING ONLY on severe emergency braking followed by brief standstill', () => {
    const s = scenarios.find((x) => x.id === 'severe-brake-stop')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
    });
    expect(decision.severity).toBe('warning');
    expect(decision.brakingOnlyCapped).toBe(true);
    expect(decision.shouldTriggerSos).toBe(false);
    expect(decision.shouldStartCheckinCountdown).toBe(false);
  });

  it('caps even hypothetically extreme braking-only composite scores below SOS threshold', () => {
    const guarded = enforceBrakingWarningInvariant(
      [
        {
          type: 'sudden_braking',
          category: 'braking',
          scoreContribution: 98,
          confidence: 0.99,
          measuredValue: -9.5,
          thresholdValue: -3.4,
          unit: 'm/s²',
          label: 'Extreme Brake',
          reason: 'Synthetic edge test',
          canEscalateToSos: false,
          timestamp: '2027-01-01T07:00:00.000Z',
        },
      ],
      98,
    );
    expect(guarded.brakingOnlyCapped).toBe(true);
    expect(guarded.cappedScore).toBe(69);
    expect(guarded.hasSosCapableSignal).toBe(false);
  });

  it('triggers SOS on rear-end truck collision, yaw spinout, scatter, and standstill (15 kids + 1 teacher + 1 driver)', () => {
    const s = scenarios.find((x) => x.id === 'rear-end-collision-sos')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
      checkinTimedOut: s.checkinTimedOut,
    });
    expect(decision.severity).toBe('sos');
    expect(decision.brakingOnlyCapped).toBe(false);
    expect(decision.shouldTriggerSos).toBe(true);
    expect(decision.primaryType).toBe('collision_suspected');
    expect(decision.riskScore).toBeGreaterThanOrEqual(70);
    expect(decision.cohortSummary.estimatedOccupants).toEqual({
      driver: 1,
      students: 15,
      teachers: 1,
      total: 17,
    });
    expect(decision.signals.some((sig) => sig.type === 'rear_impact_surge')).toBe(true);
    expect(decision.signals.some((sig) => sig.type === 'loss_of_control')).toBe(true);
    expect(decision.signals.some((sig) => sig.type === 'cohort_crash_correlation')).toBe(true);
  });

  it('triggers SOS countdown before timeout when collision is first detected', () => {
    const s = scenarios.find((x) => x.id === 'rear-end-collision-sos')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
      checkinTimedOut: false,
    });
    expect(decision.severity).toBe('sos');
    expect(decision.shouldStartCheckinCountdown).toBe(true);
    expect(decision.recommendedStatus).toBe('countdown');
    expect(decision.checkinCountdownSec).toBe(20);
  });

  it('detects simultaneous post-impact cohort GPS blackout independently of Apple devices', () => {
    const s = scenarios.find((x) => x.id === 'cohort-blackout-sos')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
    });
    expect(decision.severity).toBe('sos');
    expect(decision.cohortSummary.simultaneousBlackout).toBe(true);
    expect(decision.shouldTriggerSos).toBe(true);
  });

  it('keeps routine tunnel signal drop at warning severity only', () => {
    const s = scenarios.find((x) => x.id === 'tunnel-dropout')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
    });
    expect(decision.severity).toBe('warning');
    expect(decision.shouldTriggerSos).toBe(false);
    expect(decision.signals.some((sig) => sig.type === 'signal_dropout')).toBe(true);
  });

  it('works purely from lat/lng timestamps without speed, heading, or accelerometer fields', () => {
    const start = Date.parse('2027-01-01T08:00:00.000Z');
    const bareGps: TelemetrySample[] = [
      { userId: 'd', role: 'driver', lat: 14.9000, lng: 120.4550, recordedAt: new Date(start).toISOString() },
      { userId: 'd', role: 'driver', lat: 14.9003, lng: 120.45524, recordedAt: new Date(start + 2000).toISOString() },
      { userId: 'd', role: 'driver', lat: 14.9006, lng: 120.45548, recordedAt: new Date(start + 4000).toISOString() },
      { userId: 'd', role: 'driver', lat: 14.9009, lng: 120.45572, recordedAt: new Date(start + 6000).toISOString() },
    ];
    const decision = evaluateSafetyTelemetry({
      driverId: 'd',
      driverSamples: bareGps,
      nowMs: start + 7000,
    });
    expect(decision.cohortSummary.appleIndependent).toBe(true);
    expect(decision.severity).toBe('normal');
  });

  it('triggers SOS on national roads (MacArthur Hwy, 48 km/h) — not just expressways', () => {
    const s = scenarios.find((x) => x.id === 'national-road-collision-sos')!;
    const decision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: s.driverSamples,
      cohortTracks: s.cohortTracks,
      activeRoutePolyline: s.corridorPolyline,
      manifest: s.manifest,
      nowMs: s.nowMs,
      checkinTimedOut: s.checkinTimedOut,
    });
    expect(decision.severity).toBe('sos');
    expect(decision.corridorContext.roadClass).toBe('national');
    expect(decision.corridorContext.onExpressway).toBe(false);
    expect(decision.shouldTriggerSos).toBe(true);
    expect(decision.cohortSummary.estimatedOccupants.total).toBe(17);
  });

  it('triggers SOS on tertiary roads (28 km/h) and unmapped roads while keeping tertiary braking warning-only', () => {
    const crash = scenarios.find((x) => x.id === 'tertiary-road-collision-sos')!;
    const crashDecision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: crash.driverSamples,
      cohortTracks: crash.cohortTracks,
      activeRoutePolyline: crash.corridorPolyline,
      manifest: crash.manifest,
      nowMs: crash.nowMs,
      checkinTimedOut: crash.checkinTimedOut,
    });
    expect(crashDecision.severity).toBe('sos');
    expect(crashDecision.corridorContext.roadClass).toBe('tertiary');
    expect(crashDecision.shouldTriggerSos).toBe(true);

    const brake = scenarios.find((x) => x.id === 'tertiary-sudden-braking')!;
    const brakeDecision = evaluateSafetyTelemetry({
      driverId: 'driver-test',
      driverSamples: brake.driverSamples,
      cohortTracks: brake.cohortTracks,
      activeRoutePolyline: brake.corridorPolyline,
      manifest: brake.manifest,
      nowMs: brake.nowMs,
    });
    expect(brakeDecision.severity).toBe('warning');
    expect(brakeDecision.brakingOnlyCapped).toBe(true);
    expect(brakeDecision.shouldTriggerSos).toBe(false);

    // Unmapped rural/barangay road far from catalog corridors
    const start = Date.parse('2027-01-01T08:30:00.000Z');
    const unmappedCrash: TelemetrySample[] = [
      { userId: 'd', role: 'driver', lat: 15.2000, lng: 120.7000, speedMps: 24 / 3.6, headingDeg: 90, recordedAt: new Date(start).toISOString() },
      { userId: 'd', role: 'driver', lat: 15.2000, lng: 120.7002, speedMps: 46 / 3.6, headingDeg: 98, recordedAt: new Date(start + 1000).toISOString() },
      { userId: 'd', role: 'driver', lat: 15.2002, lng: 120.7004, speedMps: 22 / 3.6, headingDeg: 190, recordedAt: new Date(start + 2000).toISOString() },
      { userId: 'd', role: 'driver', lat: 15.2004, lng: 120.7005, speedMps: 8 / 3.6, headingDeg: 35, recordedAt: new Date(start + 3000).toISOString() },
      { userId: 'd', role: 'driver', lat: 15.2004, lng: 120.7005, speedMps: 0, headingDeg: 155, recordedAt: new Date(start + 16000).toISOString() },
    ];
    const unmappedDecision = evaluateSafetyTelemetry({
      driverId: 'd',
      driverSamples: unmappedCrash,
      manifest: { driver: 1, students: 15, teachers: 1, total: 17 },
      nowMs: start + 18000,
      checkinTimedOut: true,
    });
    expect(unmappedDecision.corridorContext.roadClass).toBe('unclassified');
    expect(unmappedDecision.severity).toBe('sos');
    expect(unmappedDecision.shouldTriggerSos).toBe(true);
  });
});
