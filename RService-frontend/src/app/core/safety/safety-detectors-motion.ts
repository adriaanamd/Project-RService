import { BZP_ROAD_CORRIDORS, SAFETY_THRESHOLDS } from './safety-config';
import { pointToPolylineDistanceM } from './safety-kinematics';
import { CorridorContext, GeoPoint, HeuristicSignal, KinematicStep, RoadClass } from './safety.model';

/**
 * HARD INVARIANT: Sudden braking always sets `canEscalateToSos: false`.
 * Even severe braking on an expressway yields WARNING ONLY unless non-braking crash evidence exists.
 */
export function detectSuddenBraking(steps: ReadonlyArray<KinematicStep>): HeuristicSignal | null {
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length === 0) return null;

  let strongestStep: KinematicStep | null = null;
  let maxDropKmh = 0;

  for (let i = 0; i < usable.length; i += 1) {
    const step = usable[i];
    if (step.accelMps2 <= SAFETY_THRESHOLDS.suddenBrakingAccelMps2) {
      if (!strongestStep || step.accelMps2 < strongestStep.accelMps2) {
        strongestStep = step;
      }
    }

    let windowDrop = 0;
    let windowSec = 0;
    for (let j = i; j >= 0; j -= 1) {
      const candidate = usable[j];
      windowSec += candidate.dtSec;
      windowDrop = Math.max(windowDrop, (candidate.prevSpeedMps - step.speedMps) * 3.6);
      if (windowSec >= SAFETY_THRESHOLDS.suddenBrakingWindowSec) break;
    }
    if (windowDrop >= SAFETY_THRESHOLDS.suddenBrakingDropKmh && windowDrop > maxDropKmh) {
      maxDropKmh = windowDrop;
      if (!strongestStep || step.accelMps2 < strongestStep.accelMps2) {
        strongestStep = step;
      }
    }
  }

  if (!strongestStep) return null;
  const isEmergencyBrake = strongestStep.accelMps2 <= SAFETY_THRESHOLDS.severeBrakingAccelMps2;
  const measured = Number(strongestStep.accelMps2.toFixed(2));
  const dropText =
    maxDropKmh >= SAFETY_THRESHOLDS.suddenBrakingDropKmh
      ? ` (speed drop ${maxDropKmh.toFixed(0)} km/h)`
      : '';

  return {
    type: 'sudden_braking',
    category: 'braking',
    scoreContribution: isEmergencyBrake ? 42 : 30,
    confidence: isEmergencyBrake ? 0.86 : 0.74,
    measuredValue: measured,
    thresholdValue: SAFETY_THRESHOLDS.suddenBrakingAccelMps2,
    unit: 'm/s²',
    label: isEmergencyBrake ? 'Severe Braking (Warning Only)' : 'Sudden Braking Detected',
    reason: `Longitudinal deceleration ${measured} m/s²${dropText} with stable heading. Capped to warning only.`,
    canEscalateToSos: false,
    timestamp: new Date(strongestStep.timestampMs).toISOString(),
  };
}

export function detectRearImpactSurge(steps: ReadonlyArray<KinematicStep>): HeuristicSignal | null {
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length === 0) return null;

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < usable.length; i += 1) {
    const step = usable[i];
    const prevKmh = step.prevSpeedMps * 3.6;
    const isRearSurge =
      prevKmh >= SAFETY_THRESHOLDS.rearImpactMinCruiseKmh &&
      (step.accelMps2 >= SAFETY_THRESHOLDS.rearImpactAccelMps2 ||
        step.deltaSpeedMps >= SAFETY_THRESHOLDS.rearImpactDeltaVMps);

    if (!isRearSurge) continue;

    let followedBySharpDrop = false;
    for (let j = i + 1; j < Math.min(usable.length, i + 4); j += 1) {
      if (usable[j].accelMps2 <= SAFETY_THRESHOLDS.rearImpactPostDropAccelMps2) {
        followedBySharpDrop = true;
        break;
      }
    }

    const score = followedBySharpDrop ? 44 : 26;
    if (
      score > bestScore ||
      (score === bestScore && bestIdx >= 0 && step.accelMps2 > usable[bestIdx].accelMps2)
    ) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) return null;
  const hit = usable[bestIdx];
  const deltaKmh = hit.deltaSpeedMps * 3.6;
  const hasReboundDrop = bestScore >= 44;

  return {
    type: 'rear_impact_surge',
    category: 'impact',
    scoreContribution: scoreForRearHit(hasReboundDrop),
    confidence: hasReboundDrop ? 0.9 : 0.72,
    measuredValue: Number(hit.accelMps2.toFixed(2)),
    thresholdValue: SAFETY_THRESHOLDS.rearImpactAccelMps2,
    unit: 'm/s²',
    label: hasReboundDrop ? 'Rear-End Impact Impulse & Rebound' : 'Sudden Forward Velocity Surge',
    reason: hasReboundDrop
      ? `Abnormal +${deltaKmh.toFixed(1)} km/h surge (${hit.accelMps2.toFixed(2)} m/s²) from ${(hit.prevSpeedMps * 3.6).toFixed(0)} km/h followed by sharp rebound drop.`
      : `Abnormal +${deltaKmh.toFixed(1)} km/h forward impulse (${hit.accelMps2.toFixed(2)} m/s²) detected.`,
    canEscalateToSos: hasReboundDrop,
    timestamp: new Date(hit.timestampMs).toISOString(),
  };
}

function scoreForRearHit(hasReboundDrop: boolean): number {
  return hasReboundDrop ? 44 : 26;
}

export function classifyCorridorContext(steps: ReadonlyArray<KinematicStep>): CorridorContext {
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length === 0) {
    return {
      roadClass: 'unclassified',
      onExpressway: false,
      isHighSpeed: false,
      corridorId: null,
      corridorName: null,
      distanceToCorridorM: null,
      speedLimitKmh: null,
    };
  }

  const latest = usable[usable.length - 1];
  const peakSpeedKmh = Math.max(...usable.map((s) => s.speedKmh));
  let bestCorridor: (typeof BZP_ROAD_CORRIDORS)[number] | null = null;
  let bestDistance = Infinity;

  for (const corridor of BZP_ROAD_CORRIDORS) {
    const dist = pointToPolylineDistanceM(latest, corridor.polyline);
    if (dist !== null && dist < bestDistance) {
      bestDistance = dist;
      bestCorridor = corridor;
    }
  }

  const matchedCorridor =
    bestCorridor && bestDistance <= bestCorridor.bufferMeters ? bestCorridor : null;
  const isHighSpeed = peakSpeedKmh >= SAFETY_THRESHOLDS.highSpeedRoadKmh;
  const inferredClass: RoadClass = matchedCorridor
    ? matchedCorridor.roadClass
    : isHighSpeed
      ? 'national'
      : 'unclassified';

  return {
    roadClass: inferredClass,
    onExpressway: inferredClass === 'expressway',
    isHighSpeed,
    corridorId: matchedCorridor?.id ?? null,
    corridorName:
      matchedCorridor?.name ??
      (isHighSpeed ? 'High-Speed Road Segment' : 'Local / Tertiary Road Segment'),
    distanceToCorridorM: Number.isFinite(bestDistance) ? Math.round(bestDistance) : null,
    speedLimitKmh: matchedCorridor?.speedLimitKmh ?? (isHighSpeed ? 80 : null),
  };
}

export function detectLossOfControl(steps: ReadonlyArray<KinematicStep>): HeuristicSignal | null {
  const usable = steps.filter(
    (s) => !s.lowQuality && s.speedKmh >= SAFETY_THRESHOLDS.lossOfControlMinSpeedKmh,
  );
  if (usable.length < 2) return null;

  let maxAbsYawRate = 0;
  let maxLateralAccel = 0;
  let peakStep: KinematicStep | null = null;
  let signReversals = 0;
  let lastSignificantSign = 0;

  for (const step of usable) {
    const absYaw = Math.abs(step.yawRateDegPerSec);
    if (absYaw > maxAbsYawRate) {
      maxAbsYawRate = absYaw;
      peakStep = step;
    }
    if (step.lateralAccelMps2 > maxLateralAccel) {
      maxLateralAccel = step.lateralAccelMps2;
    }
    if (absYaw >= 14) {
      const sign = Math.sign(step.yawRateDegPerSec);
      if (lastSignificantSign !== 0 && sign !== lastSignificantSign) {
        signReversals += 1;
      }
      lastSignificantSign = sign;
    }
  }

  if (!peakStep) return null;

  const isSpinout =
    (maxAbsYawRate >= SAFETY_THRESHOLDS.lossOfControlYawRateDegPerSec &&
      (signReversals >= SAFETY_THRESHOLDS.lossOfControlHeadingReversals ||
        maxLateralAccel >= SAFETY_THRESHOLDS.lossOfControlLateralAccelMps2)) ||
    (signReversals >= 3 && maxAbsYawRate >= SAFETY_THRESHOLDS.harshTurnYawRateDegPerSec);

  if (isSpinout) {
    return {
      type: 'loss_of_control',
      category: 'loss_of_control',
      scoreContribution: 46,
      confidence: 0.9,
      measuredValue: Number(maxAbsYawRate.toFixed(1)),
      thresholdValue: SAFETY_THRESHOLDS.lossOfControlYawRateDegPerSec,
      unit: 'deg/s',
      label: 'Loss of Control / Yaw Spinout',
      reason: `Erratic heading oscillation (${signReversals} reversals, peak yaw ${maxAbsYawRate.toFixed(1)} deg/s, lateral ${maxLateralAccel.toFixed(1)} m/s²).`,
      canEscalateToSos: true,
      timestamp: new Date(peakStep.timestampMs).toISOString(),
    };
  }

  if (maxAbsYawRate >= SAFETY_THRESHOLDS.harshTurnYawRateDegPerSec && maxLateralAccel >= 3.6) {
    return {
      type: 'harsh_turn',
      category: 'corridor',
      scoreContribution: 22,
      confidence: 0.68,
      measuredValue: Number(maxAbsYawRate.toFixed(1)),
      thresholdValue: SAFETY_THRESHOLDS.harshTurnYawRateDegPerSec,
      unit: 'deg/s',
      label: 'Harsh Swerve / Sharp Turn',
      reason: `Sharp steering maneuver (${maxAbsYawRate.toFixed(1)} deg/s) without sustained spinout oscillation.`,
      canEscalateToSos: false,
      timestamp: new Date(peakStep.timestampMs).toISOString(),
    };
  }

  return null;
}

export function detectRouteDeviation(
  steps: ReadonlyArray<KinematicStep>,
  activeRoutePolyline?: ReadonlyArray<GeoPoint>,
  corridor?: CorridorContext,
): HeuristicSignal | null {
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length === 0) return null;

  const latest = usable[usable.length - 1];
  const distToRoute = activeRoutePolyline?.length
    ? pointToPolylineDistanceM(latest, activeRoutePolyline)
    : corridor?.corridorId
      ? corridor.distanceToCorridorM
      : null;

  if (distToRoute === null) return null;

  if (distToRoute >= SAFETY_THRESHOLDS.routeDeviationSevereM) {
    return {
      type: 'route_deviation',
      category: 'corridor',
      scoreContribution: corridor?.isHighSpeed || corridor?.roadClass === 'national' ? 28 : 24,
      confidence: 0.8,
      measuredValue: Math.round(distToRoute),
      thresholdValue: SAFETY_THRESHOLDS.routeDeviationSevereM,
      unit: 'm',
      label: 'Severe Off-Road / Route Departure',
      reason: `Shuttle exited expected road corridor by ${Math.round(distToRoute)} m (shoulder/ditch/embankment departure risk).`,
      canEscalateToSos: true,
      timestamp: new Date(latest.timestampMs).toISOString(),
    };
  }

  if (distToRoute >= SAFETY_THRESHOLDS.routeDeviationWarnM && activeRoutePolyline?.length) {
    return {
      type: 'route_deviation',
      category: 'corridor',
      scoreContribution: 18,
      confidence: 0.65,
      measuredValue: Math.round(distToRoute),
      thresholdValue: SAFETY_THRESHOLDS.routeDeviationWarnM,
      unit: 'm',
      label: 'Off-Route Drift Warning',
      reason: `Vehicle drifted ${Math.round(distToRoute)} m away from active planned route.`,
      canEscalateToSos: false,
      timestamp: new Date(latest.timestampMs).toISOString(),
    };
  }

  return null;
}

export function detectCorridorSpeeding(
  steps: ReadonlyArray<KinematicStep>,
  corridor: CorridorContext,
): HeuristicSignal | null {
  if (!corridor.speedLimitKmh) return null;
  const usable = steps.filter((s) => !s.lowQuality);
  if (usable.length === 0) return null;
  const maxStep = usable.reduce((a, b) => (b.speedKmh > a.speedKmh ? b : a));
  const limit = corridor.speedLimitKmh + SAFETY_THRESHOLDS.speedingCorridorBufferKmh;
  if (maxStep.speedKmh < limit) return null;

  return {
    type: 'speeding_corridor',
    category: 'corridor',
    scoreContribution: 14,
    confidence: 0.7,
    measuredValue: Number(maxStep.speedKmh.toFixed(1)),
    thresholdValue: corridor.speedLimitKmh,
    unit: 'km/h',
    label: 'Corridor Speeding Warning',
    reason: `Sustained speed ${maxStep.speedKmh.toFixed(1)} km/h exceeds ${corridor.corridorName ?? 'corridor'} limit (${corridor.speedLimitKmh} km/h).`,
    canEscalateToSos: false,
    timestamp: new Date(maxStep.timestampMs).toISOString(),
  };
}
