import type { RoadCorridor, SafeZone } from './types.ts';

export const SAFETY_THRESHOLDS = {
  // Policy thresholds (road-class agnostic)
  warningScoreMin: 22,
  sosScoreMin: 70,
  brakingOnlyScoreCap: 69,
  checkinCountdownSec: 20,

  // GPS filtering & outlier protection
  maxAcceptableAccuracyM: 45,
  maxPlausibleSpeedMps: 65, // 234 km/h — reject GPS teleports
  minStepSeconds: 0.4,
  maxStepSeconds: 30,

  // Sudden braking (STRICTLY WARNING-ONLY across every road class)
  suddenBrakingAccelMps2: -3.4, // ~0.35g hard brake
  severeBrakingAccelMps2: -5.8, // ~0.59g emergency brake (still warning-only without crash corroboration!)
  suddenBrakingDropKmh: 20,
  suddenBrakingWindowSec: 4,

  // Rear-impact positive velocity surge (expressway, national, secondary, tertiary, or even stopped in traffic!)
  rearImpactAccelMps2: 4.2, // Abnormal forward impulse (typical school shuttle accel < 2.2 m/s^2)
  rearImpactDeltaVMps: 4.8, // +~17 km/h sudden push from behind
  rearImpactMinCruiseKmh: 0,
  rearImpactPostDropAccelMps2: -2.8,

  // Loss of control / yaw oscillation / spinout (covers low-speed tertiary & national roads too)
  lossOfControlMinSpeedKmh: 10,
  harshTurnYawRateDegPerSec: 24,
  lossOfControlYawRateDegPerSec: 36,
  lossOfControlHeadingReversals: 2,
  lossOfControlLateralAccelMps2: 4.2,

  // Road corridor context & departure (works on ANY road — mapped or unmapped)
  highSpeedRoadKmh: 60,
  speedingCorridorBufferKmh: 15,
  routeDeviationWarnM: 40,
  routeDeviationSevereM: 75,
  corridorBufferM: 120,

  // Post-event standstill / dwell (any road outside safe zones)
  standstillSpeedMps: 1.5, // < 5.4 km/h
  standstillWarnSec: 45,
  standstillSevereSec: 90,
  standstillAfterAnomalySec: 10,
  minPreStandstillSpeedKmh: 28,
  minPreAnomalySpeedKmh: 10,

  // GPS signal dropout / blackout (post-impact blackout works on any road speed >= 18 km/h)
  signalGapWarnSec: 45,
  signalGapBlackoutSec: 25,
  blackoutPreSpeedKmh: 18,

  // Multi-occupant cohort correlation (platform-agnostic — works with 0 Apple devices!)
  cohortCoMovingRadiusM: 40,
  cohortScatterRadiusM: 70,
  cohortMinDevicesForStrongSignal: 3,
  cohortSyncWindowSec: 10,
  cohortBlackoutRatio: 0.65,
} as const;

export const BZP_ROAD_CORRIDORS: ReadonlyArray<RoadCorridor> = [
  {
    id: 'subic-tipo',
    name: 'Subic–Tipo Expressway (SFEX)',
    shortName: 'Subic–Tipo Expwy',
    roadClass: 'expressway',
    speedLimitKmh: 80,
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
    roadClass: 'expressway',
    speedLimitKmh: 100,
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
    name: 'Roman Superhighway (National)',
    shortName: 'Roman Hwy',
    roadClass: 'national',
    speedLimitKmh: 80,
    bufferMeters: 160,
    polyline: [
      { lat: 14.8550, lng: 120.4650 },
      { lat: 14.8120, lng: 120.4810 },
      { lat: 14.7480, lng: 120.5050 },
      { lat: 14.6780, lng: 120.5320 },
    ],
  },
  {
    id: 'macarthur-highway-pampanga',
    name: 'MacArthur Highway (National Road)',
    shortName: 'MacArthur Hwy',
    roadClass: 'national',
    speedLimitKmh: 60,
    bufferMeters: 140,
    polyline: [
      { lat: 15.0285, lng: 120.6880 },
      { lat: 15.0720, lng: 120.6420 },
      { lat: 15.1180, lng: 120.6060 },
      { lat: 15.1580, lng: 120.5920 },
    ],
  },
  {
    id: 'zambales-national-highway',
    name: 'Olongapo–Bugallon National Highway',
    shortName: 'Zambales Nat. Hwy',
    roadClass: 'national',
    speedLimitKmh: 60,
    bufferMeters: 140,
    polyline: [
      { lat: 14.8386, lng: 120.2828 },
      { lat: 14.8595, lng: 120.2640 },
      { lat: 14.8780, lng: 120.2330 },
      { lat: 14.9180, lng: 120.1980 },
    ],
  },
  {
    id: 'kalayaan-tertiary-road',
    name: 'Kalayaan Heights Access Road (Tertiary)',
    shortName: 'Kalayaan Rd',
    roadClass: 'tertiary',
    speedLimitKmh: 30,
    bufferMeters: 90,
    polyline: [
      { lat: 14.8235, lng: 120.2845 },
      { lat: 14.8258, lng: 120.2878 },
      { lat: 14.8280, lng: 120.2918 },
      { lat: 14.8312, lng: 120.2952 },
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
