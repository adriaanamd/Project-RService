import { BZP_ROAD_CORRIDORS } from './safety-config';
import { SafetyScenarioDefinition, TelemetrySample } from './safety.model';

const BASE_TIME_MS = Date.parse('2027-01-01T07:12:00.000Z');
const SFEX = BZP_ROAD_CORRIDORS[0];
const SCTEX = BZP_ROAD_CORRIDORS[1];
const MACARTHUR = BZP_ROAD_CORRIDORS[3];
const KALAYAAN_TERTIARY = BZP_ROAD_CORRIDORS[5];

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

  // 7. National Road Rear-End Collision & Off-Road Slide (MacArthur Highway, 48 km/h)
  const nationalCrashPts: Waypoint[] = [
    { dt: 0, speedKmh: 48, heading: 332, lat: 15.0715, lng: 120.6423 },
    { dt: 2, speedKmh: 48, heading: 332, lat: 15.0718, lng: 120.6421 },
    { dt: 3, speedKmh: 71, heading: 338, lat: 15.0720, lng: 120.6420 }, // rear-end hit!
    { dt: 4, speedKmh: 42, heading: 45, lat: 15.0722, lng: 120.6424 }, // spin right
    { dt: 5, speedKmh: 18, heading: 295, lat: 15.0725, lng: 120.6429 }, // counter-spin off road
    { dt: 6, speedKmh: 0, heading: 240, lat: 15.0727, lng: 120.6431 }, // stopped off shoulder
    { dt: 20, speedKmh: 0, heading: 240, lat: 15.0727, lng: 120.6431 }, // post-impact standstill
  ];

  // 8. Tertiary Road Rear-End Collision & Spinout (Kalayaan Heights, 28 km/h)
  const tertiaryCrashPts: Waypoint[] = [
    { dt: 0, speedKmh: 28, heading: 56, lat: 14.8255, lng: 120.2874 },
    { dt: 2, speedKmh: 28, heading: 56, lat: 14.8256, lng: 120.2876 },
    { dt: 3, speedKmh: 50, heading: 62, lat: 14.8258, lng: 120.2878 }, // struck from behind!
    { dt: 4, speedKmh: 26, heading: 142, lat: 14.8259, lng: 120.2882 }, // rapid spin
    { dt: 5, speedKmh: 12, heading: 30, lat: 14.8262, lng: 120.2886 }, // counter-swing
    { dt: 6, speedKmh: 0, heading: 165, lat: 14.8263, lng: 120.2889 }, // wreck immobilized
    { dt: 19, speedKmh: 0, heading: 165, lat: 14.8263, lng: 120.2889 }, // post-impact standstill
  ];

  // 9. Tertiary Road Sudden Braking (34 -> 4 km/h, straight heading) — WARNING ONLY
  const tertiaryBrakePts: Waypoint[] = [
    { dt: 0, speedKmh: 34, heading: 56, lat: 14.8255, lng: 120.2874 },
    { dt: 1, speedKmh: 20, heading: 56, lat: 14.8256, lng: 120.2875 },
    { dt: 2, speedKmh: 7, heading: 56, lat: 14.8257, lng: 120.2876 },
    { dt: 3, speedKmh: 4, heading: 56, lat: 14.82575, lng: 120.28765 },
  ];

  return [
    {
      id: 'normal-run',
      title: 'Normal Road Run (SCTEX Example)',
      subtitle: 'Steady 76–79 km/h cruise with 15 students + 1 teacher + 1 driver. Zero alerts.',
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
      id: 'tertiary-sudden-braking',
      title: 'Tertiary Road Sudden Braking',
      subtitle: 'Hard stop 34 → 4 km/h on a local school road with stable heading. Still WARNING ONLY.',
      expectedOutcome: 'warning',
      badgeText: 'WARNING ONLY',
      driverSamples: toSamples(driverId, 'driver', tertiaryBrakePts),
      cohortTracks: buildCohortMirror(tertiaryBrakePts, 15),
      manifest: manifest17,
      corridorPolyline: [...KALAYAAN_TERTIARY.polyline],
      nowMs: BASE_TIME_MS + 6_000,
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
      title: 'Expressway Rear-End Collision & Spinout',
      subtitle: 'SCTEX example: hit from behind (84→112 km/h), yaw oscillation, shoulder exit, standstill & scatter.',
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
      id: 'national-road-collision-sos',
      title: 'National Road Rear-End Collision',
      subtitle: 'MacArthur Hwy (48 km/h): rear strike, spinout, off-shoulder slide, standstill & occupant scatter.',
      expectedOutcome: 'sos',
      badgeText: 'SOS CRITICAL',
      driverSamples: toSamples(driverId, 'driver', nationalCrashPts),
      cohortTracks: buildCohortMirror(nationalCrashPts, 15, { scatterAfterDt: 6 }),
      manifest: manifest17,
      corridorPolyline: [...MACARTHUR.polyline],
      nowMs: BASE_TIME_MS + 22_000,
      checkinTimedOut: true,
    },
    {
      id: 'tertiary-road-collision-sos',
      title: 'Tertiary Road Rear-End Collision',
      subtitle: 'Kalayaan Access Rd (28 km/h): rear strike, yaw spinout, standstill & scatter. Any road triggers SOS.',
      expectedOutcome: 'sos',
      badgeText: 'SOS CRITICAL',
      driverSamples: toSamples(driverId, 'driver', tertiaryCrashPts),
      cohortTracks: buildCohortMirror(tertiaryCrashPts, 15, { scatterAfterDt: 6 }),
      manifest: manifest17,
      corridorPolyline: [...KALAYAAN_TERTIARY.polyline],
      nowMs: BASE_TIME_MS + 21_000,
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
