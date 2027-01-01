import { SAFETY_THRESHOLDS } from './config.ts';
import { detectSuddenBraking } from './detectors-braking.ts';
import { detectLossOfControl } from './detectors-control.ts';
import { detectRearImpactSurge } from './detectors-impact.ts';
import { deriveKinematics, haversineDistanceM, sortAndFilterSamples } from './kinematics.ts';
import type {
  CohortEvaluation,
  HeuristicSignal,
  OccupantBreakdown,
  TelemetrySample,
} from './types.ts';

function computeCentroid(points: ReadonlyArray<{ lat: number; lng: number }>): { lat: number; lng: number } | null {
  if (points.length === 0) return null;
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lng = points.reduce((sum, p) => sum + p.lng, 0) / points.length;
  return { lat, lng };
}

/**
 * Platform-agnostic multi-occupant cohort correlation.
 * Works identically on Android, iOS, web PWA, and budget phones with zero reliance
 * on proprietary OS crash-detection chips (e.g., Apple Crash Detection).
 */
export function evaluateCohortCorrelation(
  driverSamples: ReadonlyArray<TelemetrySample>,
  cohortTracks: ReadonlyArray<ReadonlyArray<TelemetrySample>> = [],
  manifest?: Partial<OccupantBreakdown>,
  nowMs = Date.now(),
): { cohort: CohortEvaluation; signal: HeuristicSignal | null } {
  const orderedDriver = sortAndFilterSamples(driverSamples);
  const driverStart = orderedDriver[0] ?? null;
  const driverEnd = orderedDriver[orderedDriver.length - 1] ?? null;
  const driverSteps = deriveKinematics(orderedDriver);
  const driverLastHighSpeed = driverSteps
    .slice(-6)
    .some((s) => s.speedKmh >= SAFETY_THRESHOLDS.blackoutPreSpeedKmh);

  let coMovingCount = 0;
  let synchronizedBrakeCount = 0;
  let synchronizedAnomalyCount = 0;
  let blackoutCount = 0;
  let preDropHighSpeedCount = 0;
  let teacherDevices = 0;
  let studentDevices = 0;
  const endPoints: Array<{ lat: number; lng: number }> = [];

  if (driverEnd) endPoints.push({ lat: driverEnd.lat, lng: driverEnd.lng });

  for (const track of cohortTracks) {
    const ordered = sortAndFilterSamples(track);
    if (ordered.length === 0) continue;

    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    if (last.role === 'teacher') teacherDevices += 1;
    if (last.role === 'student') studentDevices += 1;

    // Check co-moving proximity to shuttle earlier in the window
    const nearDriverStart = driverStart
      ? haversineDistanceM(first, driverStart) <= SAFETY_THRESHOLDS.cohortCoMovingRadiusM
      : true;
    if (nearDriverStart) coMovingCount += 1;

    endPoints.push({ lat: last.lat, lng: last.lng });

    const steps = deriveKinematics(ordered);
    const braked = Boolean(detectSuddenBraking(steps));
    const rearHit = Boolean(detectRearImpactSurge(steps));
    const spunOut = Boolean(detectLossOfControl(steps));
    const wasHighSpeed = steps.slice(-6).some((s) => s.speedKmh >= SAFETY_THRESHOLDS.blackoutPreSpeedKmh);

    if (braked) synchronizedBrakeCount += 1;
    if (rearHit || spunOut) synchronizedAnomalyCount += 1;
    if (wasHighSpeed) preDropHighSpeedCount += 1;

    const gapSec = (nowMs - Date.parse(last.recordedAt)) / 1000;
    if (gapSec >= SAFETY_THRESHOLDS.signalGapBlackoutSec) {
      blackoutCount += 1;
    }
  }

  // Dispersion radius across latest positions of co-moving occupants
  const centroid = computeCentroid(endPoints);
  let dispersionRadiusM = 0;
  if (centroid && endPoints.length >= 2) {
    dispersionRadiusM = Math.max(...endPoints.map((p) => haversineDistanceM(centroid, p)));
  }

  const trackedTotal = cohortTracks.length;
  const blackoutRatio = trackedTotal > 0 ? blackoutCount / trackedTotal : 0;
  const simultaneousBlackout =
    trackedTotal >= SAFETY_THRESHOLDS.cohortMinDevicesForStrongSignal &&
    blackoutRatio >= SAFETY_THRESHOLDS.cohortBlackoutRatio &&
    (preDropHighSpeedCount >= 2 || driverLastHighSpeed);

  const postImpactScatter =
    coMovingCount >= 2 &&
    dispersionRadiusM >= SAFETY_THRESHOLDS.cohortScatterRadiusM;

  const estimatedDriver = Math.max(0, manifest?.driver ?? 1);
  const estimatedStudents = Math.max(studentDevices, manifest?.students ?? studentDevices);
  const estimatedTeachers = Math.max(teacherDevices, manifest?.teachers ?? teacherDevices);

  const cohort: CohortEvaluation = {
    devicesTracked: trackedTotal + (orderedDriver.length > 0 ? 1 : 0),
    coMovingCount,
    synchronizedBrakeCount,
    synchronizedAnomalyCount,
    blackoutCount,
    preDropHighSpeedCount,
    dispersionRadiusM: Math.round(dispersionRadiusM),
    postImpactScatter,
    simultaneousBlackout,
    appleIndependent: true,
    estimatedOccupants: {
      driver: estimatedDriver,
      students: estimatedStudents,
      teachers: estimatedTeachers,
      total: estimatedDriver + estimatedStudents + estimatedTeachers,
    },
  };

  const ts = new Date(nowMs).toISOString();

  // Multi-device crash corroboration (scatter, synchronized impact/spinout, or post-speed blackout)
  if (synchronizedAnomalyCount >= 2 || postImpactScatter || simultaneousBlackout) {
    const reasons: string[] = [];
    if (synchronizedAnomalyCount >= 2) {
      reasons.push(`${synchronizedAnomalyCount} co-moving devices recorded simultaneous impact/yaw anomalies`);
    }
    if (postImpactScatter) {
      reasons.push(`post-event occupant dispersion reached ${Math.round(dispersionRadiusM)} m`);
    }
    if (simultaneousBlackout) {
      reasons.push(`${blackoutCount}/${trackedTotal} devices dropped offline together after high-speed travel`);
    }

    return {
      cohort,
      signal: {
        type: 'cohort_crash_correlation',
        category: 'cohort',
        scoreContribution:
          synchronizedAnomalyCount >= 2 && (postImpactScatter || simultaneousBlackout) ? 45 : 34,
        confidence: 0.94,
        measuredValue: Math.max(synchronizedAnomalyCount, blackoutCount, Math.round(dispersionRadiusM)),
        thresholdValue: SAFETY_THRESHOLDS.cohortMinDevicesForStrongSignal,
        unit: postImpactScatter && synchronizedAnomalyCount < 2 ? 'm' : 'devices',
        label: 'Multi-Occupant Cohort Crash Corroboration',
        reason: `${reasons.join('; ')}. Platform-agnostic GPS cluster analysis (${cohort.estimatedOccupants.total} occupants).`,
        canEscalateToSos: true,
        timestamp: ts,
      },
    };
  }

  // Co-moving braking mirrors are expected during a traffic stop — DO NOT escalate to SOS!
  return { cohort, signal: null };
}
