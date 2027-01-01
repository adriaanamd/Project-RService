import { BZP_EXPRESSWAY_CORRIDORS } from './safety-config';
import { SafetyScenarioDefinition, TelemetrySample } from './safety.model';

const BASE_TIME_MS = Date.parse('2027-01-01T07:12:00.000Z');
const SCTEX = BZP_EXPRESSWAY_CORRIDORS[1];
const SFEX = BZP_EXPRESSWAY_CORRIDORS[0];

interface Waypoint {
  dt: number;
  speedKmh: number;
  heading: number;
  lat: number;
  lng: number;
  platform?: string;
}

function toSamples(
  userId: string,
  role: TelemetrySample['role'],
  points: ReadonlyArray<Waypoint>,
): TelemetrySample[] {
  return points.map((p) => ({
    userId,
    role,
    lat: p.lat,
    lng: p.lng,
    speedMps: p.speedKmh / 3.6,
    headingDeg: p.heading,
    accuracyM: 7.5,
    recordedAt: new Date(BASE_TIME_MS + p.dt * 1000).toISOString(),
    source: 'simulated',
    devicePlatform: p.platform ?? 'android',
  }));
}

function buildCohortMirror(
  driverPoints: ReadonlyArray<Waypoint>,
  countStudents: number,
  options?: { scatterAfterDt?: number; dropAfterDt?: number },
): TelemetrySample[][] {
  const tracks: TelemetrySample[][] = [];
  const total = countStudents + 1; // +1 teacher

  for (let i = 0; i < total; i += 1) {
    const isTeacher = i === 0;
    const role: 'teacher' | 'student' = isTeacher ? 'teacher' : 'student';
    const userId = isTeacher ? 'sim-teacher-1' : `sim-student-${i}`;
    // Deliberate cross-platform mix with zero Apple Crash Detection dependency
    const platform = i % 3 === 0 ? 'android-budget' : i % 3 === 1 ? 'web-pwa' : 'android';
    const angle = (i / total) * Math.PI * 2;
    const filtered = driverPoints
      .filter((pt) => (options?.dropAfterDt !== undefined ? pt.dt <= options.dropAfterDt : true))
      .map((pt) => {
        const scattered =
          options?.scatterAfterDt !== undefined && pt.dt >= options.scatterAfterDt;
        const offsetDeg = scattered ? 0.00095 + (i % 4) * 0.00022 : 0.00003;
        return {
          ...pt,
          lat: pt.lat + Math.sin(angle) * offsetDeg,
          lng: pt.lng + Math.cos(angle) * offsetDeg,
          platform,
        };
      });
    tracks.push(toSamples(userId, role, filtered));
  }

  return tracks;
}

export function buildSafetyScenarios(driverId = 'u-driver-1'): SafetyScenarioDefinition[] {
  const manifest17 = { driver: 1, students: 15, teachers: 1, total: 17 };

  // 1. Normal expressway morning run
  const normalPts: Waypoint[] = [
    { dt: 0, speedKmh: 76, heading: 34, lat: 14.8990, lng: 120.4545 },
    { dt: 3, speedKmh: 78, heading: 34, lat: 14.8996, lng: 120.4550 },
    { dt: 6, speedKmh: 77, heading: 35, lat: 14.9002, lng: 120.4555 },
    { dt: 9, speedKmh: 79, heading: 35, lat: 14.9008, lng: 120.4560 },
    { dt: 12, speedKmh: 76, heading: 35, lat: 14.9014, lng: 120.4566 },
  ];

  // 2. Sudden braking on SCTEX (traffic jam) — MUST stay WARNING ONLY
  const brakePts: Waypoint[] = [
    { dt: 0, speedKmh: 88, heading: 34, lat: 14.8990, lng: 120.4545 },
    { dt: 1, speedKmh: 86, heading: 34, lat: 14.8992, lng: 120.4547 },
    { dt: 2, speedKmh: 62, heading: 34, lat: 14.8994, lng: 120.4548 },
    { dt: 3, speedKmh: 38, heading: 34, lat: 14.8995, lng: 120.4549 },
    { dt: 4, speedKmh: 22, heading: 34, lat: 14.8996, lng: 120.4550 },
    { dt: 6, speedKmh: 25, heading: 34, lat: 14.8997, lng: 120.4551 },
  ];

  // 3. Severe emergency braking + brief traffic stop — STILL MUST stay WARNING ONLY
  const brakeStopPts: Waypoint[] = [
    { dt: 0, speedKmh: 92, heading: 34, lat: 14.8990, lng: 120.4545 },
    { dt: 1, speedKmh: 64, heading: 34, lat: 14.8992, lng: 120.4547 },
    { dt: 2, speedKmh: 34, heading: 34, lat: 14.8993, lng: 120.4548 },
    { dt: 3, speedKmh: 4, heading: 34, lat: 14.89935, lng: 120.45485 },
    { dt: 10, speedKmh: 0, heading: 34, lat: 14.89935, lng: 120.45485 },
    { dt: 18, speedKmh: 0, heading: 34, lat: 14.89935, lng: 120.45485 },
  ];

  // 4. SCTEX Rear-End Truck Collision & Loss of Control (15 kids + 1 teacher + 1 driver)
  const crashPts: Waypoint[] = [
    { dt: 0, speedKmh: 84, heading: 34, lat: 14.9005, lng: 120.4558 },
    { dt: 2, speedKmh: 84, heading: 34, lat: 14.9009, lng: 120.4561 },
    { dt: 3, speedKmh: 112, heading: 39, lat: 14.9012, lng: 120.4564 }, // rear-end truck push!
    { dt: 4, speedKmh: 76, heading: 108, lat: 14.9014, lng: 120.4569 }, // yaw right spinout
    { dt: 5, speedKmh: 42, heading: 12, lat: 14.9018, lng: 120.4576 }, // violent counter-spin
    { dt: 6, speedKmh: 16, heading: 128, lat: 14.9015, lng: 120.4584 }, // off-corridor shoulder slide
    { dt: 7, speedKmh: 0, heading: 142, lat: 14.9014, lng: 120.4588 }, // wreck stops
    { dt: 24, speedKmh: 0, heading: 142, lat: 14.9014, lng: 120.4588 }, // post-impact standstill
  ];

  // 5. High-speed post-anomaly cohort GPS blackout
  const blackoutPts: Waypoint[] = [
    { dt: 0, speedKmh: 88, heading: 65, lat: 14.8442, lng: 120.3305 },
    { dt: 2, speedKmh: 88, heading: 65, lat: 14.8444, lng: 120.3310 },
    { dt: 3, speedKmh: 114, heading: 72, lat: 14.8447, lng: 120.3316 },
    { dt: 4, speedKmh: 62, heading: 138, lat: 14.8449, lng: 120.3321 },
  ];

  // 6. Benign tunnel signal drop (no pre-drop impact/yaw anomaly) — WARNING ONLY
  const tunnelPts: Waypoint[] = [
    { dt: 0, speedKmh: 68, heading: 65, lat: 14.8442, lng: 120.3305 },
    { dt: 3, speedKmh: 66, heading: 65, lat: 14.8445, lng: 120.3311 },
    { dt: 6, speedKmh: 64, heading: 65, lat: 14.8448, lng: 120.3316 },
  ];

  return [
    {
      id: 'normal-run',
      title: 'Normal Expressway Run',
      subtitle: 'Steady 76–79 km/h cruise along SCTEX with 15 students + 1 teacher + 1 driver.',
      expectedOutcome: 'normal',
      badgeText: 'NORMAL',
      driverSamples: toSamples(driverId, 'driver', normalPts),
      cohortTracks: buildCohortMirror(normalPts, 15),
      manifest: manifest17,
      corridorPolyline: [...SCTEX.polyline],
      nowMs: BASE_TIME_MS + 14_000,
    },
    {
      id: 'sudden-braking',
      title: 'Expressway Sudden Braking (Traffic)',
      subtitle: 'Hard decel 88 → 22 km/h with stable heading across all 17 devices. Must emit WARNING ONLY.',
      expectedOutcome: 'warning',
      badgeText: 'WARNING ONLY',
      driverSamples: toSamples(driverId, 'driver', brakePts),
      cohortTracks: buildCohortMirror(brakePts, 15),
      manifest: manifest17,
      corridorPolyline: [...SCTEX.polyline],
      nowMs: BASE_TIME_MS + 8_000,
    },
    {
      id: 'severe-brake-stop',
      title: 'Emergency Braking + Brief Stop',
      subtitle: 'Severe decel 92 → 0 km/h on straight line with 18s standstill. Still capped to WARNING ONLY.',
      expectedOutcome: 'warning',
      badgeText: 'WARNING ONLY',
      driverSamples: toSamples(driverId, 'driver', brakeStopPts),
      cohortTracks: buildCohortMirror(brakeStopPts, 15),
      manifest: manifest17,
      corridorPolyline: [...SCTEX.polyline],
      nowMs: BASE_TIME_MS + 20_000,
    },
    {
      id: 'rear-end-collision-sos',
      title: 'Rear-End Truck Collision & Spinout',
      subtitle: 'SCTEX hit from behind (84→112 km/h surge), yaw oscillation, shoulder exit, standstill & occupant scatter.',
      expectedOutcome: 'sos',
      badgeText: 'SOS CRITICAL',
      driverSamples: toSamples(driverId, 'driver', crashPts),
      cohortTracks: buildCohortMirror(crashPts, 15, { scatterAfterDt: 7 }),
      manifest: manifest17,
      corridorPolyline: [...SCTEX.polyline],
      nowMs: BASE_TIME_MS + 26_000,
      checkinTimedOut: true,
    },
    {
      id: 'cohort-blackout-sos',
      title: 'Post-Impact Cohort GPS Blackout',
      subtitle: 'High-speed rear shock followed by all 16 passenger devices going dark simultaneously on SFEX.',
      expectedOutcome: 'sos',
      badgeText: 'SOS CRITICAL',
      driverSamples: toSamples(driverId, 'driver', blackoutPts),
      cohortTracks: buildCohortMirror(blackoutPts, 15, { dropAfterDt: 4 }),
      manifest: manifest17,
      corridorPolyline: [...SFEX.polyline],
      nowMs: BASE_TIME_MS + 40_000,
    },
    {
      id: 'tunnel-dropout',
      title: 'Routine Tunnel Signal Drop',
      subtitle: 'Clean cruise at 64–68 km/h then signal gap of 55s with zero shock. Warning only — no SOS cry-wolf.',
      expectedOutcome: 'warning',
      badgeText: 'WARNING ONLY',
      driverSamples: toSamples(driverId, 'driver', tunnelPts),
      cohortTracks: buildCohortMirror(tunnelPts, 15, { dropAfterDt: 6 }),
      manifest: manifest17,
      corridorPolyline: [...SFEX.polyline],
      nowMs: BASE_TIME_MS + 61_000,
    },
  ];
}
