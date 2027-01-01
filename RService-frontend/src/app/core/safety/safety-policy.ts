import { DEFAULT_SAFE_ZONES, SAFETY_THRESHOLDS } from './safety-config';
import {
  detectSignalDropout,
  detectUnusualStandstill,
  evaluateCohortCorrelation,
} from './safety-detectors-context';
import {
  classifyCorridorContext,
  detectCorridorSpeeding,
  detectLossOfControl,
  detectRearImpactSurge,
  detectRouteDeviation,
  detectSuddenBraking,
} from './safety-detectors-motion';
import { deriveKinematics, sortAndFilterSamples } from './safety-kinematics';
import {
  HeuristicDecision,
  HeuristicSignal,
  SafetyEvaluationInput,
  SafetyIncidentStatus,
  SafetyIncidentType,
} from './safety.model';

const ALLOWED_TRANSITIONS: Record<SafetyIncidentStatus, ReadonlyArray<SafetyIncidentStatus>> = {
  warning: ['countdown', 'sos_active', 'acknowledged', 'resolved', 'false_alarm'],
  countdown: ['sos_active', 'acknowledged', 'resolved', 'false_alarm'],
  sos_active: ['acknowledged', 'dispatched', 'resolved', 'false_alarm'],
  acknowledged: ['dispatched', 'resolved', 'false_alarm'],
  dispatched: ['resolved', 'false_alarm'],
  resolved: [],
  false_alarm: [],
};

export function canTransitionSafetyStatus(
  from: SafetyIncidentStatus,
  to: SafetyIncidentStatus,
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

function pickPrimaryType(
  signals: ReadonlyArray<HeuristicSignal>,
  isSos: boolean,
): SafetyIncidentType | null {
  if (signals.length === 0) return null;
  if (signals.some((s) => s.type === 'manual_sos')) return 'manual_sos';
  const hasRearHit = signals.some((s) => s.type === 'rear_impact_surge');
  const hasLossOfControl = signals.some((s) => s.type === 'loss_of_control');
  if (isSos && (hasRearHit || (hasLossOfControl && signals.some((s) => s.canEscalateToSos)))) {
    return 'collision_suspected';
  }
  const sorted = [...signals].sort((a, b) => b.scoreContribution - a.scoreContribution);
  return sorted[0].type;
}

/**
 * HARD SAFETY INVARIANT:
 * Guarantees mathematically that sudden braking alone (even severe braking mirrored
 * across 17 co-moving devices on an expressway, or braking into a brief traffic stop)
 * can NEVER escalate past `warning` severity or trigger an SOS dispatch.
 */
export function enforceBrakingWarningInvariant(
  signals: ReadonlyArray<HeuristicSignal>,
  rawScore: number,
): { cappedScore: number; brakingOnlyCapped: boolean; hasSosCapableSignal: boolean } {
  const hasSosCapableSignal = signals.some((s) => s.canEscalateToSos);
  const hasBraking = signals.some((s) => s.type === 'sudden_braking');

  if (hasBraking && !hasSosCapableSignal) {
    return {
      cappedScore: Math.min(rawScore, SAFETY_THRESHOLDS.brakingOnlyScoreCap),
      brakingOnlyCapped: true,
      hasSosCapableSignal: false,
    };
  }

  return {
    cappedScore: Math.min(100, rawScore),
    brakingOnlyCapped: false,
    hasSosCapableSignal,
  };
}

export function evaluateSafetyTelemetry(input: SafetyEvaluationInput): HeuristicDecision {
  const nowMs = input.nowMs ?? Date.now();
  const orderedDriver = sortAndFilterSamples(input.driverSamples);
  const steps = deriveKinematics(orderedDriver);
  const corridorContext = classifyCorridorContext(steps);

  const signals: HeuristicSignal[] = [];

  if (input.manualSos) {
    signals.push({
      type: 'manual_sos',
      category: 'manual',
      scoreContribution: 100,
      confidence: 1,
      measuredValue: 1,
      thresholdValue: 1,
      unit: 'trigger',
      label: 'Manual SOS Triggered',
      reason: 'Occupant or driver manually activated the platform-agnostic emergency SOS button.',
      canEscalateToSos: true,
      timestamp: new Date(nowMs).toISOString(),
    });
  }

  const brakingSignal = detectSuddenBraking(steps);
  if (brakingSignal) signals.push(brakingSignal);

  const rearImpactSignal = detectRearImpactSurge(steps);
  if (rearImpactSignal) signals.push(rearImpactSignal);

  const controlSignal = detectLossOfControl(steps);
  if (controlSignal) signals.push(controlSignal);

  const deviationSignal = detectRouteDeviation(steps, input.activeRoutePolyline, corridorContext);
  if (deviationSignal) signals.push(deviationSignal);

  const speedingSignal = detectCorridorSpeeding(steps, corridorContext);
  if (speedingSignal) signals.push(speedingSignal);

  const { cohort, signal: cohortSignal } = evaluateCohortCorrelation(
    orderedDriver,
    input.cohortTracks,
    input.manifest,
    nowMs,
  );
  if (cohortSignal) signals.push(cohortSignal);

  const hasPrecursorAnomaly = Boolean(
    rearImpactSignal ||
      (controlSignal && controlSignal.type === 'loss_of_control') ||
      cohortSignal ||
      deviationSignal?.canEscalateToSos,
  );

  const standstillSignal = detectUnusualStandstill(
    steps,
    corridorContext,
    hasPrecursorAnomaly,
    input.safeZones ?? DEFAULT_SAFE_ZONES,
  );
  if (standstillSignal) signals.push(standstillSignal);

  const dropoutSignal = detectSignalDropout(orderedDriver, steps, nowMs, hasPrecursorAnomaly);
  if (dropoutSignal) signals.push(dropoutSignal);

  const rawScore = signals.reduce((sum, s) => sum + s.scoreContribution, 0);
  const { cappedScore, brakingOnlyCapped, hasSosCapableSignal } =
    enforceBrakingWarningInvariant(signals, rawScore);

  const maxConfidence =
    signals.length > 0 ? Math.max(...signals.map((s) => s.confidence)) : 0;

  const isManualSos = Boolean(input.manualSos);
  const isSosEligible =
    isManualSos ||
    (hasSosCapableSignal &&
      (cappedScore >= SAFETY_THRESHOLDS.sosScoreMin || Boolean(input.checkinTimedOut)));

  const isWarning = !isSosEligible && cappedScore >= SAFETY_THRESHOLDS.warningScoreMin;
  const primaryType = pickPrimaryType(signals, isSosEligible);

  const immediateSos =
    isManualSos ||
    Boolean(input.checkinTimedOut) ||
    Boolean(cohort.simultaneousBlackout && hasSosCapableSignal);

  const shouldStartCheckinCountdown = isSosEligible && !immediateSos;
  const shouldTriggerSos = isSosEligible && immediateSos;

  const occupantCount = cohort.estimatedOccupants.total;
  const corridorLabel = corridorContext.corridorName ?? 'active route';

  let summary = 'Normal shuttle operation — no safety anomalies detected.';
  if (isManualSos) {
    summary = `Manual SOS triggered on ${corridorLabel} (${occupantCount} occupants: ${cohort.estimatedOccupants.students} students, ${cohort.estimatedOccupants.teachers} teacher${cohort.estimatedOccupants.teachers === 1 ? '' : 's'}, ${cohort.estimatedOccupants.driver} driver).`;
  } else if (isSosEligible) {
    summary = `${primaryType === 'collision_suspected' ? 'Suspected collision / loss of control' : 'Critical safety anomaly'} on ${corridorLabel} — score ${cappedScore}/100, ${occupantCount} occupants at risk (${cohort.estimatedOccupants.students} students, ${cohort.estimatedOccupants.teachers} teacher${cohort.estimatedOccupants.teachers === 1 ? '' : 's'}, ${cohort.estimatedOccupants.driver} driver).`;
  } else if (isWarning && brakingOnlyCapped) {
    summary = `Sudden braking warning on ${corridorLabel} — heading stable, capped to warning only (no SOS dispatched).`;
  } else if (isWarning) {
    summary = `${signals[0]?.label ?? 'Safety warning'} on ${corridorLabel} — score ${cappedScore}/100 (monitoring only).`;
  }

  return {
    severity: isSosEligible ? 'sos' : isWarning ? 'warning' : 'normal',
    recommendedStatus: shouldTriggerSos
      ? 'sos_active'
      : shouldStartCheckinCountdown
        ? 'countdown'
        : isWarning
          ? 'warning'
          : 'monitoring',
    primaryType,
    riskScore: Math.round(cappedScore),
    rawScore: Math.round(rawScore),
    confidence: Number(maxConfidence.toFixed(3)),
    brakingOnlyCapped,
    shouldWarnAdmin: isWarning || isSosEligible,
    shouldStartCheckinCountdown,
    shouldTriggerSos,
    checkinCountdownSec: shouldStartCheckinCountdown ? SAFETY_THRESHOLDS.checkinCountdownSec : 0,
    signals,
    corridorContext,
    cohortSummary: cohort,
    summary,
    dedupKey: `${input.driverId}:${isSosEligible ? 'sos' : primaryType ?? 'normal'}`,
  };
}
