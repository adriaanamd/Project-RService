import type { ExpresswayCorridor, SafeZone } from './types.ts';

export const SAFETY_THRESHOLDS = {
  // Policy thresholds
  warningScoreMin: 22,
  sosScoreMin: 70,
  brakingOnlyScoreCap: 69,
  checkinCountdownSec: 20,

  // GPS filtering & outlier protection
  maxAcceptableAccuracyM: 45,
  maxPlausibleSpeedMps: 65, // 234 km/h — reject GPS teleports
  minStepSeconds: 0.4,
  maxStepSeconds: 30,

  // Sudden braking (STRICTLY WARNING-ONLY)
  suddenBrakingAccelMps2: -3.4, // ~0.35g hard brake
  severeBrakingAccelMps2: -5.8, // ~0.59g emergency brake (still warning-only without crash corroboration!)
  suddenBrakingDropKmh: 24,
  suddenBrakingWindowSec: 4,

  // Rear-impact positive velocity surge (struck from behind!)
  rearImpactAccelMps2: 4.5, // Abnormal sudden forward surge (typical bus accel < 2.2 m/s^2)
  rearImpactDeltaVMps: 5.5, // +~20 km/h instantaneous push from behind
  rearImpactMinCruiseKmh: 35,
  rearImpactPostDropAccelMps2: -3.0,

  // Loss of control / yaw oscillation / spinout
  harshTurnYawRateDegPerSec: 24,
  lossOfControlYawRateDegPerSec: 38,
  lossOfControlHeadingReversals: 2,
  lossOfControlLateralAccelMps2: 4.8,

  // Expressway & corridor deviation
  expresswaySpeedKmh: 60,
  speedingCorridorBufferKmh: 15,
  routeDeviationWarnM: 45,
  routeDeviationSevereM: 90,
  corridorBufferM: 120,

  // Post-event standstill / dwell
  standstillSpeedMps: 1.5, // < 5.4 km/h
  standstillWarnSec: 45,
  standstillSevereSec: 90,
  standstillAfterAnomalySec: 12,
  minPreStandstillSpeedKmh: 50,

  // GPS signal dropout / blackout
  signalGapWarnSec: 45,
  signalGapBlackoutSec: 25,
  blackoutPreSpeedKmh: 50,

  // Multi-occupant cohort correlation (platform-agnostic — works with 0 Apple devices!)
  cohortCoMovingRadiusM: 40,
  cohortScatterRadiusM: 75,
  cohortMinDevicesForStrongSignal: 3,
  cohortSyncWindowSec: 10,
  cohortBlackoutRatio: 0.65,
} as const;

export const BZP_EXPRESSWAY_CORRIDORS: ReadonlyArray<ExpresswayCorridor> = [
  {
    id: 'subic-tipo',
    name: 'Subic–Tipo Expressway (SFEX)',
    shortName: 'Subic–Tipo Expwy',
    speedLimitKmh: 80,
    minExpresswaySpeedKmh: 55,
    bufferMeters: 160,
    polyline: [
      { lat: 14.8285, lng: 120.2898 },
      { lat: 14.8352, lng: 120.3085 },
      { lat: 14.8448, lng: 120.3315 },
      { lat: 14.8555, lng: 120.3620 },
      { lat: 14.8632, lng: 120.3910 },
      { lat: 14.8705, lng: 120.4220 },
    ],
  },
  {
    id: 'sctex-bataan-pampanga',
    name: 'SCTEX (Tipo – Dinalupihan – Porac – Clark)',
    shortName: 'SCTEX Corridor',
    speedLimitKmh: 100,
    minExpresswaySpeedKmh: 65,
    bufferMeters: 200,
    polyline: [
      { lat: 14.8705, lng: 120.4220 },
      { lat: 14.9012, lng: 120.4565 },
      { lat: 14.9488, lng: 120.4892 },
      { lat: 15.0124, lng: 120.5250 },
      { lat: 15.0845, lng: 120.5480 },
      { lat: 15.1620, lng: 120.5620 },
    ],
  },
  {
    id: 'roman-superhighway',
    name: 'Roman Superhighway (Bataan)',
    shortName: 'Roman Hwy',
    speedLimitKmh: 80,
    minExpresswaySpeedKmh: 55,
    bufferMeters: 160,
    polyline: [
      { lat: 14.8550, lng: 120.4650 },
      { lat: 14.8120, lng: 120.4810 },
      { lat: 14.7480, lng: 120.5050 },
      { lat: 14.6780, lng: 120.5320 },
    ],
  },
];

export const DEFAULT_SAFE_ZONES: ReadonlyArray<SafeZone> = [
  {
    id: 'rshs3-campus',
    name: 'RSHS III Campus (Kalayaan Heights)',
    lat: 14.8266,
    lng: 120.2895,
    radiusM: 180,
  },
  {
    id: 'tipo-toll',
    name: 'Tipo Toll Plaza',
    lat: 14.8705,
    lng: 120.4220,
    radiusM: 140,
  },
];
