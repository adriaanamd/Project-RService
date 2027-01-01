import { SAFETY_THRESHOLDS } from './config.ts';
import type { GeoPoint, KinematicStep, TelemetrySample } from './types.ts';

const EARTH_RADIUS_M = 6_371_000;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceM(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function computeBearingDeg(a: GeoPoint, b: GeoPoint): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLng = toRadians(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  const raw = ((toDeg - fromDeg + 540) % 360) - 180;
  return raw === -180 ? 180 : raw;
}

export function pointToSegmentDistanceM(point: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const refLat = toRadians(point.lat);
  const metersPerDegLat = 111_320;
  const metersPerDegLng = Math.max(1, 111_320 * Math.cos(refLat));

  const px = 0;
  const py = 0;
  const ax = (a.lng - point.lng) * metersPerDegLng;
  const ay = (a.lat - point.lat) * metersPerDegLat;
  const bx = (b.lng - point.lng) * metersPerDegLng;
  const by = (b.lat - point.lat) * metersPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function pointToPolylineDistanceM(
  point: GeoPoint,
  polyline: ReadonlyArray<GeoPoint>,
): number | null {
  if (polyline.length === 0) return null;
  if (polyline.length === 1) return haversineDistanceM(point, polyline[0]);

  let minDist = Infinity;
  for (let i = 1; i < polyline.length; i += 1) {
    const dist = pointToSegmentDistanceM(point, polyline[i - 1], polyline[i]);
    if (dist < minDist) minDist = dist;
  }
  return Number.isFinite(minDist) ? minDist : null;
}

export function sortAndFilterSamples(
  samples: ReadonlyArray<TelemetrySample>,
): TelemetrySample[] {
  return [...samples]
    .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && !Number.isNaN(Date.parse(s.recordedAt)))
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
}

export function deriveKinematics(samples: ReadonlyArray<TelemetrySample>): KinematicStep[] {
  const ordered = sortAndFilterSamples(samples);
  if (ordered.length < 2) return [];

  const steps: KinematicStep[] = [];
  let prevAccel = 0;

  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1];
    const curr = ordered[i];
    const prevMs = Date.parse(prev.recordedAt);
    const currMs = Date.parse(curr.recordedAt);
    const dtSec = (currMs - prevMs) / 1000;

    if (dtSec < SAFETY_THRESHOLDS.minStepSeconds || dtSec > SAFETY_THRESHOLDS.maxStepSeconds) {
      continue;
    }

    const distanceM = haversineDistanceM(prev, curr);
    const derivedSpeed = distanceM / dtSec;
    const prevSpeed =
      prev.speedMps !== null && prev.speedMps !== undefined && Number.isFinite(prev.speedMps)
        ? Math.max(0, prev.speedMps)
        : steps.length > 0
          ? steps[steps.length - 1].speedMps
          : derivedSpeed;
    const speedMps =
      curr.speedMps !== null && curr.speedMps !== undefined && Number.isFinite(curr.speedMps)
        ? Math.max(0, curr.speedMps)
        : derivedSpeed;

    const accuracyM = curr.accuracyM ?? 10;
    const lowQuality =
      accuracyM > SAFETY_THRESHOLDS.maxAcceptableAccuracyM ||
      derivedSpeed > SAFETY_THRESHOLDS.maxPlausibleSpeedMps ||
      speedMps > SAFETY_THRESHOLDS.maxPlausibleSpeedMps;

    const deltaSpeedMps = speedMps - prevSpeed;
    const derivedAccel = deltaSpeedMps / dtSec;
    // Prefer GPS-derived longitudinal accel; blend optional device accelerometer only when present & lower-noise
    const accelMps2 =
      curr.accelMps2 !== null && curr.accelMps2 !== undefined && Number.isFinite(curr.accelMps2)
        ? derivedAccel * 0.65 + curr.accelMps2 * 0.35
        : derivedAccel;
    const jerkMps3 = (accelMps2 - prevAccel) / dtSec;

    const bearingDeg = distanceM >= 0.8 ? computeBearingDeg(prev, curr) : (steps[steps.length - 1]?.bearingDeg ?? curr.headingDeg ?? 0);
    const prevHeading =
      prev.headingDeg !== null && prev.headingDeg !== undefined && Number.isFinite(prev.headingDeg)
        ? prev.headingDeg
        : steps[steps.length - 1]?.headingDeg ?? steps[steps.length - 1]?.bearingDeg ?? bearingDeg;
    const currHeading =
      curr.headingDeg !== null && curr.headingDeg !== undefined && Number.isFinite(curr.headingDeg)
        ? curr.headingDeg
        : distanceM >= 0.8
          ? bearingDeg
          : prevHeading;
    const yawDeltaDeg = shortestAngleDeltaDeg(prevHeading, currHeading);
    const yawRateDegPerSec = yawDeltaDeg / dtSec;
    const lateralAccelMps2 = speedMps * Math.abs(toRadians(yawRateDegPerSec));

    steps.push({
      timestampMs: currMs,
      lat: curr.lat,
      lng: curr.lng,
      distanceM,
      dtSec,
      speedMps,
      speedKmh: speedMps * 3.6,
      prevSpeedMps: prevSpeed,
      deltaSpeedMps,
      accelMps2,
      jerkMps3,
      bearingDeg,
      headingDeg: currHeading,
      yawDeltaDeg,
      yawRateDegPerSec,
      lateralAccelMps2,
      accuracyM,
      lowQuality,
    });

    prevAccel = accelMps2;
  }

  return steps;
}
