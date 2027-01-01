import { SAFETY_THRESHOLDS } from './config.ts';
import type { HeuristicSignal, KinematicStep } from './types.ts';

/**
 * Detects a rear-end collision surge signature: an abnormal positive velocity jump
 * while already cruising at road/expressway speed, optionally followed by abrupt deceleration.
 * Typical school shuttles cannot accelerate > +4.5 m/s² at 35+ km/h under engine power alone.
 */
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

    // Check if followed by violent braking or deceleration within next 3 samples
    let followedBySharpDrop = false;
    for (let j = i + 1; j < Math.min(usable.length, i + 4); j += 1) {
      if (usable[j].accelMps2 <= SAFETY_THRESHOLDS.rearImpactPostDropAccelMps2) {
        followedBySharpDrop = true;
        break;
      }
    }

    const score = followedBySharpDrop ? 44 : 26;
    if (score > bestScore || (score === bestScore && bestIdx >= 0 && step.accelMps2 > usable[bestIdx].accelMps2)) {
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
    scoreContribution: bestScore,
    confidence: hasReboundDrop ? 0.9 : 0.72,
    measuredValue: Number(hit.accelMps2.toFixed(2)),
    thresholdValue: SAFETY_THRESHOLDS.rearImpactAccelMps2,
    unit: 'm/s²',
    label: hasReboundDrop ? 'Rear-End Impact Impulse & Rebound' : 'Sudden Forward Velocity Surge',
    reason: hasReboundDrop
      ? `Abnormal +${deltaKmh.toFixed(1)} km/h surge (${hit.accelMps2.toFixed(2)} m/s²) at ${(hit.prevSpeedMps * 3.6).toFixed(0)} km/h followed by sharp rebound drop.`
      : `Abnormal +${deltaKmh.toFixed(1)} km/h forward impulse (${hit.accelMps2.toFixed(2)} m/s²) while cruising.`,
    canEscalateToSos: hasReboundDrop,
    timestamp: new Date(hit.timestampMs).toISOString(),
  };
}
