import { DEFAULT_SAFE_ZONES, SAFETY_THRESHOLDS } from './config.ts';
import { haversineDistanceM, sortAndFilterSamples } from './kinematics.ts';
import type {
  CorridorContext,
  HeuristicSignal,
  KinematicStep,
  SafeZone,
  TelemetrySample,
} from './types.ts';

function isInsideSafeZone(point: { lat: number; lng: number }, safeZones: ReadonlyArray<SafeZone>): boolean {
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
  const lastMs = Date.parse(last.recordedAt);
  const gapSec = (nowMs - lastMs) / 1000;
  const recentMoving = steps.slice(-5).some((s) => s.speedKmh >= SAFETY_THRESHOLDS.blackoutPreSpeedKmh);
  const threshold = hasPrecursorAnomaly && recentMoving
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
