# Heuristics-Based Safety Incident Tracking & SOS System

RService includes a **platform-agnostic, heuristics-based safety agent** designed to detect severe shuttle incidents on **any road class** — expressways, national highways, secondary/tertiary roads, local streets, or unmapped barangay roads (for example, a rear-end collision and loss of control carrying 15 students, 1 teacher/chaperone, and 1 driver) — alert school administrators immediately, and dispatch SOS notifications **completely independently of proprietary OS crash detection** (e.g., Apple Crash Detection / iOS Emergency SOS).

## Why Position Heuristics (Zero Apple Dependency)?

Apple's Crash Detection only protects owners of newer iPhones/Apple Watches and does not correlate a multi-occupant school shuttle cohort for school transport coordinators. RService evaluates **pure time-series GPS positions** (lat/lng, derived speed, acceleration, yaw rate, corridor offset, dwell time, signal blackout, and multi-device cluster correlation) across Android, iOS, web PWAs, and budget phones. Optional `DeviceMotionEvent` accelerometer readings are fused strictly as a bonus enhancement when present — never required.

## Hard Safety Invariant: Sudden Braking = Warning Only

> **Invariant:** A sudden braking event alone **never** escalates to `sos` severity or starts an auto-SOS countdown — even under extreme deceleration (`< -5.8 m/s²`), on any road class (expressway, national, tertiary, or local), with 17 co-moving devices braking together, or followed by a brief straight-line traffic stop.

Enforced in **three independent layers**:
1. **Detector Layer** (`detectors-braking.ts` / `safety-detectors-motion.ts`): Always sets `canEscalateToSos: false`.
2. **Policy Layer** (`enforceBrakingWarningInvariant`): Caps any braking-only composite score at `69` (strictly below the `70` SOS threshold) and sets `brakingOnlyCapped = true`.
3. **Database Layer** (`chk_safety_braking_never_auto_sos` + `upsert_safety_incident` RPC): Rejects/clamps braking-only rows from ever being written with `severity = 'sos'`.

## Heuristic Signals & Scoring

| Signal | Threshold | Score | SOS-Capable? | Purpose |
| --- | --- | --- | --- | --- |
| `sudden_braking` | `a <= -3.4 m/s²` or `Δv >= 20 km/h` in 4s | 30–42 | **No** (Warning only) | Advises admins of hard braking on any road while keeping heading stable |
| `harsh_turn` | `|yaw| >= 24 deg/s` + `a_lat >= 3.6 m/s²` | 22 | **No** (Warning only) | Flags abrupt single steering maneuver |
| `speeding_corridor` | `> limit + 15 km/h` | 14 | **No** (Warning only) | Flags corridor overspeeding |
| `rear_impact_surge` | `a >= +4.2 m/s²` or `Δv >= +4.8 m/s` (any road speed, even stopped) | 26 / 44 | Yes (with rebound drop) | Rear-end strike impulse signature on expressway, national, or tertiary roads |
| `loss_of_control` | `|yaw| >= 36 deg/s` (from `>= 10 km/h`) + reversals or `a_lat >= 4.2 m/s²` | 46 | Yes | Spinout / erratic loss-of-control oscillation at highway or low road speeds |
| `route_deviation` | `>= 75 m` off road corridor | 24 / 28 | Yes (any road class) | Shoulder / ditch / embankment departure |
| `unusual_standstill` | `v <= 1.5 m/s` outside safe zones (`>= 10s` post-anomaly) | 18 / 28 | Yes (post-anomaly only) | Roadway immobility after impact on any road |
| `signal_dropout` | `>= 45s` benign / `>= 25s` post-shock (`>= 18 km/h`) | 20 / 32 | Yes (post-anomaly only) | Distinguishes tunnel/dead-zone drops from post-crash blackout |
| `cohort_crash_correlation` | Synchronized anomalies, `>= 70 m` scatter, or `>= 65%` blackout | 34 / 45 | Yes | Cross-device confirmation across shuttle passengers |
| `manual_sos` | Hold-to-SOS button | 100 | Immediate SOS | Manual emergency trigger bypassing countdown |

## Road Classes & Reference Corridors (Works on Any Road, Mapped or Unmapped)

Detectors never require an expressway match — unmapped secondary, tertiary, and barangay roads are classified as `unclassified` and run the exact same collision, spinout, standstill, blackout, and cohort rules. Built-in Bataan–Zambales–Pampanga reference corridors cover all major tiers:

- **Expressways:** Subic–Tipo Expressway (SFEX, 80 km/h), SCTEX (100 km/h)
- **National Roads:** Roman Superhighway (80 km/h), MacArthur Highway (60 km/h), Olongapo–Bugallon National Highway (60 km/h)
- **Tertiary / Local School Approach Roads:** Kalayaan Heights Access Road (30 km/h)
- **Unmapped Roads:** Any road segment outside the catalog (`roadClass: 'unclassified'`)

## Privacy & Retention (Data Privacy Act of 2012 / R.A. 10173)

- `telemetry_ring_samples` holds transient rolling GPS windows with a **15-minute TTL** (`expires_at`) and automatic purge RPC (`purge_expired_telemetry_samples()`).
- Permanent `safety_incidents` records persist **incident snapshots only** (trigger coordinates, summarized kinematics curve, occupant breakdown counts, and heuristic evidence).
- Approved **parents** receive only a calm, non-identifying shuttle safety status summary (`mapSafetyIncidentRow` strips exact coordinates, evidence internals, and other students' identities).
- All 5 new tables enforce PostgreSQL **Row Level Security (RLS)** (`default deny`).

## Architecture & Endpoints

- **Backend Agent:** `RService-backend/supabase/functions/_shared/safety-agent/`
- **Edge Function:** `RService-backend/supabase/functions/incidents/`
  - `GET /incidents` — role-scoped list (`parent` gets redacted summaries)
  - `GET /incidents/:id` — incident detail + timeline events
  - `POST /incidents/telemetry` — single sample ingestion + live heuristic evaluation
  - `POST /incidents/telemetry/batch` — offline-first bulk sync (up to 250 samples)
  - `POST /incidents/sos` — manual SOS dispatch
  - `POST /incidents/:id/checkin` — `safe` | `need_help` | `timeout` response
  - `PATCH /incidents/manifest` — update onboard teacher/chaperone and student headcount
  - `POST /incidents/:id/transition` — admin lifecycle (`acknowledged`, `dispatched`, `sos_active`, `resolved`, `false_alarm`)
  - `POST /incidents/scan` — admin sweep + TTL purge
- **Push Alerts:** `send-push` routes `safety_sos` events to Android `rservice_emergency_sos` high-priority alarm channel.
- **Admin Command Center:** `/admin` → **Safety & SOS** tab + persistent global **SOS Alert Banner** (live incident queue, map preview, kinematic sparklines, evidence breakdown, and response timeline).
- **Mobile Safety UX:** `/app/map` → **Hold-to-SOS HUD**, **Quick Onboard Manifest**, **Braking Warning Advisory**, **Cancelable 20s Check-In Modal**, and **Parent Safety Banner**.

## Inspiration

The idempotent incident deduplication pattern, active-trip evaluation sweeps, bulk offline telemetry sync, and real-time admin alert emission draw architectural inspiration from `macutie/eduroute`, redesigned from the ground up for RService's Angular + Supabase Edge Function stack, multi-occupant school-shuttle kinematics, Data Privacy Act constraints, and the strict sudden-braking warning-only invariant.
