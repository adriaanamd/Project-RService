import { DEFAULT_SAFE_ZONES, SAFETY_THRESHOLDS } from './safety-config';
import {
  detectLossOfControl,
  detectRearImpactSurge,
  detectSuddenBraking,
} from './safety-detectors-motion';
import { deriveKinematics, haversineDistanceM, sortAndFilterSamples } from './safety-kinematics';
import {
  CohortEvaluation,
  CohortPoint,
  CorridorContext,
  HeuristicSignal,
  KinematicStep,
  OccupantBreakdown,
  SafeZone,
  TelemetrySample,
} from './safety.model';

function isInsideSafeZone(
  point: { lat: number; lng: number },
  safeZones: ReadonlyArray<SafeZone>,
): boolean {
  return safeZones.some((zone) => haversineDistanceM(point, zone) <= zone.radiusM);
}

export function detectUnusualStandstill(
  steps: ReadonlyArray<KinematicStep>,
  corridor: CorridorContext,
  hasPrecursorAnomaly: boolean,
  safeZones: ReadonlyArray<SafeZone> = DEFAULT_SAFE_ZONES,
): HeuristicSignal | null {
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length < 2) return null;

  const peakSpeedKmh = Math.max(...usable.map((s) => s.speedKmh));
  const minRequiredPeak = hasPrecursorAnomaly
    ? SAFETY_THRESHOLDS.minPreAnomalySpeedKmh
    : SAFETY_THRESHOLDS.minPreStandstillSpeedKmh;
  if (peakSpeedKmh < minRequiredPeak && !hasPrecursorAnomaly) {
    return null;
  }

  const latest = usable[usable.length - 1];
  if (isInsideSafeZone(latest, safeZones)) return null;
  if (latest.speedMps > SAFETY_THRESHOLDS.standstillSpeedMps) return null;

  let standstillStartMs = latest.timestampMs;
  for (let i = usable.length - 1; i >= 0; i -= 1) {
    if (usable[i].speedMps <= SAFETY_THRESHOLDS.standstillSpeedMps) {
      standstillStartMs = usable[i].timestampMs;
    } else {
      break;
    }
  }

  const dwellSec = (latest.timestampMs - standstillStartMs) / 1000;
  const requiredSec = hasPrecursorAnomaly
    ? SAFETY_THRESHOLDS.standstillAfterAnomalySec
    : SAFETY_THRESHOLDS.standstillWarnSec;

  if (dwellSec < requiredSec) return null;

  const severeDwell = dwellSec >= SAFETY_THRESHOLDS.standstillSevereSec || hasPrecursorAnomaly;
  return {
    type: 'unusual_standstill',
    category: 'standstill',
    scoreContribution: hasPrecursorAnomaly ? 28 : severeDwell ? 26 : 18,
    confidence: hasPrecursorAnomaly ? 0.88 : 0.68,
    measuredValue: Math.round(dwellSec),
    thresholdValue: requiredSec,
    unit: 's',
    label: hasPrecursorAnomaly
      ? 'Post-Impact Roadway Standstill'
      : 'Unscheduled Roadway Stop',
    reason: hasPrecursorAnomaly
      ? `Immobilized for ${Math.round(dwellSec)} s outside safe zones immediately after a road anomaly (${corridor.roadClass}).`
      : `Stationary for ${Math.round(dwellSec)} s on/near ${corridor.corridorName ?? 'active road'} outside registered stops.`,
    canEscalateToSos: hasPrecursorAnomaly,
    timestamp: new Date(latest.timestampMs).toISOString(),
  };
}

export function detectSignalDropout(
  rawSamples: ReadonlyArray<TelemetrySample>,
  steps: ReadonlyArray<KinematicStep>,
  nowMs: number,
  hasPrecursorAnomaly: boolean,
): HeuristicSignal | null {
  const ordered = sortAndFilterSamples(rawSamples);
  if (ordered.length === 0) return null;

  const last = ordered[ordered.length - 1];
  const gapSec = (nowMs - Date.parse(last.recordedAt)) / 1000;
  const recentMoving = steps
    .slice(-5)
    .some((s) => s.speedKmh >= SAFETY_THRESHOLDS.blackoutPreSpeedKmh);
  const threshold =
    hasPrecursorAnomaly && recentMoving
      ? SAFETY_THRESHOLDS.signalGapBlackoutSec
      : SAFETY_THRESHOLDS.signalGapWarnSec;

  if (gapSec < threshold) return null;

  const isPostAnomalyBlackout = hasPrecursorAnomaly && recentMoving;
  return {
    type: 'signal_dropout',
    category: 'dropout',
    scoreContribution: isPostAnomalyBlackout ? 32 : 20,
    confidence: isPostAnomalyBlackout ? 0.85 : 0.62,
    measuredValue: Math.round(gapSec),
    thresholdValue: threshold,
    unit: 's',
    label: isPostAnomalyBlackout
      ? 'Post-Anomaly GPS Blackout'
      : 'Telemetry Signal Disconnected',
    reason: isPostAnomalyBlackout
      ? `GPS silenced for ${Math.round(gapSec)} s right after roadway impact/yaw shock (possible device damage).`
      : `No position update received for ${Math.round(gapSec)} s (tunnel or weak signal warning).`,
    canEscalateToSos: isPostAnomalyBlackout,
    timestamp: new Date(nowMs).toISOString(),
  };
}

function computeCentroid(
  points: ReadonlyArray<{ lat: number; lng: number }>,
): { lat: number; lng: number } | null {
  if (points.length === 0) return null;
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lng = points.reduce((sum, p) => sum + p.lng, 0) / points.length;
  return { lat, lng };
}

function anonymizedInitials(role: 'driver' | 'student' | 'teacher', index: number): string {
  if (role === 'driver') return 'DRV';
  if (role === 'teacher') return `T${index}`;
  return `S${index}`;
}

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
  const latestPoints: CohortPoint[] = [];

  if (driverEnd) {
    endPoints.push({ lat: driverEnd.lat, lng: driverEnd.lng });
    latestPoints.push({
      initials: 'DRV',
      role: 'driver',
      lat: driverEnd.lat,
      lng: driverEnd.lng,
      status:
        detectRearImpactSurge(driverSteps) || detectLossOfControl(driverSteps)
          ? 'anomaly'
          : detectSuddenBraking(driverSteps)
            ? 'braking'
            : 'ok',
    });
  }

  for (const track of cohortTracks) {
    const ordered = sortAndFilterSamples(track);
    if (ordered.length === 0) continue;

    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    let ptRole: 'driver' | 'student' | 'teacher' = 'student';
    let roleIdx = 1;
    if (last.role === 'teacher') {
      teacherDevices += 1;
      ptRole = 'teacher';
      roleIdx = teacherDevices;
    } else if (last.role === 'student') {
      studentDevices += 1;
      ptRole = 'student';
      roleIdx = studentDevices;
    }

    const nearDriverStart = driverStart
      ? haversineDistanceM(first, driverStart) <= SAFETY_THRESHOLDS.cohortCoMovingRadiusM
      : true;
    if (nearDriverStart) coMovingCount += 1;

    endPoints.push({ lat: last.lat, lng: last.lng });

    const steps = deriveKinematics(ordered);
    const braked = Boolean(detectSuddenBraking(steps));
    const rearHit = Boolean(detectRearImpactSurge(steps));
    const spunOut = Boolean(detectLossOfControl(steps));
    const wasHighSpeed = steps
      .slice(-6)
      .some((s) => s.speedKmh >= SAFETY_THRESHOLDS.blackoutPreSpeedKmh);
    const isBlackout = (nowMs - Date.parse(last.recordedAt)) / 1000 >= SAFETY_THRESHOLDS.signalGapBlackoutSec;

    if (braked) synchronizedBrakeCount += 1;
    if (rearHit || spunOut) synchronizedAnomalyCount += 1;
    if (wasHighSpeed) preDropHighSpeedCount += 1;
    if (isBlackout) blackoutCount += 1;

    latestPoints.push({
      initials: anonymizedInitials(ptRole, roleIdx),
      role: ptRole,
      lat: last.lat,
      lng: last.lng,
      status: isBlackout ? 'blackout' : rearHit || spunOut ? 'anomaly' : braked ? 'braking' : 'ok',
    });
  }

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
    coMovingCount >= 2 && dispersionRadiusM >= SAFETY_THRESHOLDS.cohortScatterRadiusM;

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
    latestPoints,
  };

  if (synchronizedAnomalyCount >= 2 || postImpactScatter || simultaneousBlackout) {
    const reasons: string[] = [];
    if (synchronizedAnomalyCount >= 2) {
      reasons.push(
        `${synchronizedAnomalyCount} co-moving devices recorded simultaneous impact/yaw anomalies`,
      );
    }
    if (postImpactScatter) {
      reasons.push(`post-event occupant dispersion reached ${Math.round(dispersionRadiusM)} m`);
    }
    if (simultaneousBlackout) {
      reasons.push(
        `${blackoutCount}/${trackedTotal} devices dropped offline together after roadway movement`,
      );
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
        timestamp: new Date(nowMs).toISOString(),
      },
    };
  }

  return { cohort, signal: null };
}
