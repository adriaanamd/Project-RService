export type SafetySeverity = 'info' | 'warning' | 'sos';

export type SafetyIncidentType =
  | 'sudden_braking'
  | 'harsh_turn'
  | 'speeding_corridor'
  | 'signal_dropout'
  | 'unusual_standstill'
  | 'route_deviation'
  | 'rear_impact_surge'
  | 'loss_of_control'
  | 'cohort_crash_correlation'
  | 'collision_suspected'
  | 'manual_sos';

export type SafetyIncidentStatus =
  | 'warning'
  | 'countdown'
  | 'sos_active'
  | 'acknowledged'
  | 'dispatched'
  | 'resolved'
  | 'false_alarm';

export type SafetyEventKind =
  | 'detected'
  | 'score_updated'
  | 'braking_capped'
  | 'checkin_prompted'
  | 'checkin_confirmed_safe'
  | 'checkin_timeout_sos'
  | 'manual_sos_triggered'
  | 'admin_acknowledged'
  | 'admin_dispatched'
  | 'admin_escalated'
  | 'admin_resolved'
  | 'admin_false_alarm';

export type TelemetrySource = 'gps' | 'hybrid' | 'simulated';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface TelemetrySample extends GeoPoint {
  userId: string;
  role: 'driver' | 'student' | 'teacher' | 'admin';
  accuracyM?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  accelMps2?: number | null;
  recordedAt: string;
  source?: TelemetrySource;
  devicePlatform?: string;
}

export interface TelemetrySnapshotPoint {
  recordedAt: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg: number | null;
  accelMps2: number | null;
  yawRateDegPerSec?: number | null;
}

export interface KinematicStep {
  timestampMs: number;
  lat: number;
  lng: number;
  distanceM: number;
  dtSec: number;
  speedMps: number;
  speedKmh: number;
  prevSpeedMps: number;
  deltaSpeedMps: number;
  accelMps2: number;
  jerkMps3: number;
  bearingDeg: number;
  headingDeg: number | null;
  yawDeltaDeg: number;
  yawRateDegPerSec: number;
  lateralAccelMps2: number;
  accuracyM: number;
  lowQuality: boolean;
}

export type RoadClass =
  | 'expressway'
  | 'national'
  | 'secondary'
  | 'tertiary'
  | 'local'
  | 'unclassified';

export interface RoadCorridor {
  id: string;
  name: string;
  shortName: string;
  roadClass: RoadClass;
  speedLimitKmh: number;
  bufferMeters: number;
  polyline: ReadonlyArray<GeoPoint>;
}

export interface CorridorContext {
  roadClass: RoadClass;
  onExpressway: boolean;
  isHighSpeed: boolean;
  corridorId: string | null;
  corridorName: string | null;
  distanceToCorridorM: number | null;
  speedLimitKmh: number | null;
}

export interface SafeZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
}

export interface OccupantBreakdown {
  driver: number;
  students: number;
  teachers: number;
  total: number;
}

export interface CohortPoint {
  initials: string;
  role: 'driver' | 'student' | 'teacher';
  lat: number;
  lng: number;
  status: 'ok' | 'braking' | 'anomaly' | 'blackout';
}

export interface CohortEvaluation {
  devicesTracked: number;
  coMovingCount: number;
  synchronizedBrakeCount: number;
  synchronizedAnomalyCount: number;
  blackoutCount: number;
  preDropHighSpeedCount: number;
  dispersionRadiusM: number;
  postImpactScatter: boolean;
  simultaneousBlackout: boolean;
  appleIndependent: true;
  estimatedOccupants: OccupantBreakdown;
  latestPoints?: CohortPoint[];
}

export interface HeuristicSignal {
  type: SafetyIncidentType;
  category:
    | 'braking'
    | 'impact'
    | 'loss_of_control'
    | 'corridor'
    | 'standstill'
    | 'dropout'
    | 'cohort'
    | 'manual';
  scoreContribution: number;
  confidence: number;
  measuredValue: number;
  thresholdValue: number;
  unit: string;
  label: string;
  reason: string;
  canEscalateToSos: boolean;
  timestamp: string;
}

export interface HeuristicDecision {
  severity: SafetySeverity | 'normal';
  recommendedStatus: SafetyIncidentStatus | 'monitoring';
  primaryType: SafetyIncidentType | null;
  riskScore: number;
  rawScore: number;
  confidence: number;
  brakingOnlyCapped: boolean;
  shouldWarnAdmin: boolean;
  shouldStartCheckinCountdown: boolean;
  shouldTriggerSos: boolean;
  checkinCountdownSec: number;
  signals: HeuristicSignal[];
  corridorContext: CorridorContext;
  cohortSummary: CohortEvaluation;
  summary: string;
  dedupKey: string;
}

export interface SafetyIncidentRecord {
  id: string;
  driverId: string;
  driverName: string;
  reportedByUserId: string | null;
  incidentType: SafetyIncidentType;
  severity: SafetySeverity;
  status: SafetyIncidentStatus;
  riskScore: number;
  peakRiskScore: number;
  confidence: number;
  brakingOnlyCapped: boolean;
  summary: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  occupants: OccupantBreakdown;
  corridorContext: CorridorContext;
  evidence: HeuristicSignal[];
  telemetrySnapshot: TelemetrySnapshotPoint[];
  cohortSummary: CohortEvaluation;
  sourcePlatform: string;
  isSimulation: boolean;
  checkinDeadlineAt: string | null;
  sosTriggeredAt: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  dispatchedAt: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  detectedAt: string;
  updatedAt: string;
}

export interface SafetyIncidentEvent {
  id: string;
  incidentId: string;
  actorId: string | null;
  actorName?: string;
  kind: SafetyEventKind;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface SafetyAlertRecord {
  id: string;
  incidentId: string;
  recipientRole: 'admin' | 'driver' | 'student' | 'parent';
  recipientUserId: string | null;
  severity: SafetySeverity;
  title: string;
  message: string;
  channel: 'in_app' | 'push' | 'both';
  acknowledgedAt: string | null;
  createdAt: string;
}

export interface SafetyStats {
  activeSos: number;
  unacknowledgedSos: number;
  activeWarnings: number;
  pendingCheckins: number;
  resolvedToday: number;
  occupantsAtRisk: number;
}

export interface SafetyScenarioDefinition {
  id: string;
  title: string;
  subtitle: string;
  expectedOutcome: 'normal' | 'warning' | 'sos';
  badgeText: string;
  driverSamples: TelemetrySample[];
  cohortTracks: TelemetrySample[][];
  manifest: OccupantBreakdown;
  corridorPolyline?: GeoPoint[];
  nowMs: number;
  checkinTimedOut?: boolean;
}

export interface SafetyEvaluationInput {
  driverId: string;
  driverSamples: ReadonlyArray<TelemetrySample>;
  cohortTracks?: ReadonlyArray<ReadonlyArray<TelemetrySample>>;
  activeRoutePolyline?: ReadonlyArray<GeoPoint>;
  manifest?: Partial<OccupantBreakdown>;
  safeZones?: ReadonlyArray<SafeZone>;
  nowMs?: number;
  manualSos?: boolean;
  checkinTimedOut?: boolean;
}
