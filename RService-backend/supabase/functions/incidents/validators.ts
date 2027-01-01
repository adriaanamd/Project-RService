import type {
  SafetyIncidentStatus,
  TelemetrySample,
  TelemetrySource,
} from '../_shared/safety-agent/types.ts';

export interface TelemetryIngestBody {
  driverId?: string;
  lat?: number;
  lng?: number;
  accuracyM?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  accelMps2?: number | null;
  recordedAt?: string;
  source?: TelemetrySource;
  devicePlatform?: string;
  onboardStudentsOverride?: number | null;
  chaperoneCount?: number | null;
}

export interface TelemetryBatchBody {
  driverId?: string;
  samples?: TelemetryIngestBody[];
}

export interface ManualSosBody {
  driverId?: string;
  lat?: number;
  lng?: number;
  note?: string;
  teacherCount?: number;
  studentCount?: number;
}

export interface CheckinBody {
  response?: 'safe' | 'need_help' | 'timeout';
  note?: string;
}

export interface TransitionBody {
  status?: SafetyIncidentStatus;
  note?: string;
}

export interface ManifestBody {
  driverId?: string;
  chaperoneCount?: number;
  onboardStudentsOverride?: number | null;
}

const VALID_SOURCES = new Set<TelemetrySource>(['gps', 'hybrid', 'simulated']);
const VALID_STATUSES = new Set<SafetyIncidentStatus>([
  'warning',
  'countdown',
  'sos_active',
  'acknowledged',
  'dispatched',
  'resolved',
  'false_alarm',
]);

export function validateTelemetrySample(
  raw: TelemetryIngestBody,
  userId: string,
  role: 'driver' | 'student' | 'teacher' | 'admin',
): { sample?: TelemetrySample; error?: string } {
  if (typeof raw.lat !== 'number' || !Number.isFinite(raw.lat) || raw.lat < -90 || raw.lat > 90) {
    return { error: 'lat must be a finite number between -90 and 90' };
  }
  if (typeof raw.lng !== 'number' || !Number.isFinite(raw.lng) || raw.lng < -180 || raw.lng > 180) {
    return { error: 'lng must be a finite number between -180 and 180' };
  }
  if (raw.accuracyM !== undefined && raw.accuracyM !== null && (!Number.isFinite(raw.accuracyM) || raw.accuracyM < 0)) {
    return { error: 'accuracyM must be non-negative' };
  }
  if (raw.speedMps !== undefined && raw.speedMps !== null && (!Number.isFinite(raw.speedMps) || raw.speedMps < 0)) {
    return { error: 'speedMps must be non-negative' };
  }
  if (raw.headingDeg !== undefined && raw.headingDeg !== null && !Number.isFinite(raw.headingDeg)) {
    return { error: 'headingDeg must be a finite number' };
  }
  const recordedAt = raw.recordedAt && !Number.isNaN(Date.parse(raw.recordedAt))
    ? new Date(raw.recordedAt).toISOString()
    : new Date().toISOString();
  const source: TelemetrySource = raw.source && VALID_SOURCES.has(raw.source) ? raw.source : 'gps';

  return {
    sample: {
      userId,
      role,
      lat: raw.lat,
      lng: raw.lng,
      accuracyM: raw.accuracyM ?? 10,
      speedMps: raw.speedMps ?? null,
      headingDeg: raw.headingDeg ?? null,
      accelMps2: typeof raw.accelMps2 === 'number' && Number.isFinite(raw.accelMps2) ? raw.accelMps2 : null,
      recordedAt,
      source,
      devicePlatform: String(raw.devicePlatform ?? 'unknown').slice(0, 48),
    },
  };
}

export function isValidIncidentStatus(value: unknown): value is SafetyIncidentStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value as SafetyIncidentStatus);
}
