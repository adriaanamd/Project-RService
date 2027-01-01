import { SAFETY_THRESHOLDS } from './config.ts';
import type { HeuristicSignal, KinematicStep } from './types.ts';

/**
 * Detects sudden longitudinal braking purely from position/speed kinematics.
 * HARD SAFETY INVARIANT: This detector ALWAYS sets `canEscalateToSos: false`.
 * Sudden braking on its own must only emit warnings — never SOS alerts.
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

    // Also inspect multi-sample deceleration windows (handles smooth 2-4s emergency braking)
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
  const dropText = maxDropKmh >= SAFETY_THRESHOLDS.suddenBrakingDropKmh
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
