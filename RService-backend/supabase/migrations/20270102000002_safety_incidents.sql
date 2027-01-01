-- Safety incidents snapshot table (privacy-first: stores incident context only, not permanent raw tracks)
CREATE TABLE public.safety_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.drivers(user_id) ON DELETE CASCADE,
  reported_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  dedup_key text NOT NULL,
  incident_type public.safety_incident_type NOT NULL,
  severity public.safety_severity NOT NULL DEFAULT 'warning',
  status public.safety_incident_status NOT NULL DEFAULT 'warning',
  risk_score numeric(5,2) NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  peak_risk_score numeric(5,2) NOT NULL DEFAULT 0 CHECK (peak_risk_score BETWEEN 0 AND 100),
  confidence numeric(4,3) NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 1),
  braking_only_capped boolean NOT NULL DEFAULT false,
  summary text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  speed_kmh double precision CHECK (speed_kmh IS NULL OR speed_kmh >= 0),
  heading double precision,
  occupant_driver_count integer NOT NULL DEFAULT 1 CHECK (occupant_driver_count >= 0),
  occupant_student_count integer NOT NULL DEFAULT 0 CHECK (occupant_student_count >= 0),
  occupant_teacher_count integer NOT NULL DEFAULT 0 CHECK (occupant_teacher_count >= 0),
  occupant_total integer GENERATED ALWAYS AS (
    occupant_driver_count + occupant_student_count + occupant_teacher_count
  ) STORED,
  corridor_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  telemetry_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  cohort_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_platform text NOT NULL DEFAULT 'gps_heuristic',
  is_simulation boolean NOT NULL DEFAULT false,
  checkin_deadline_at timestamptz,
  sos_triggered_at timestamptz,
  acknowledged_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  acknowledged_at timestamptz,
  dispatched_at timestamptz,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution_note text,
  detected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_safety_braking_never_auto_sos CHECK (
    NOT (incident_type = 'sudden_braking' AND braking_only_capped = true AND severity = 'sos')
  )
);

-- Deduplicate active incidents per shuttle and incident key (matches idempotent upsert pattern)
CREATE UNIQUE INDEX uq_safety_incidents_active_dedup
  ON public.safety_incidents (driver_id, dedup_key)
  WHERE status IN ('warning', 'countdown', 'sos_active', 'acknowledged', 'dispatched');

CREATE INDEX idx_safety_incidents_status_severity
  ON public.safety_incidents (status, severity, detected_at DESC);

CREATE INDEX idx_safety_incidents_driver_detected
  ON public.safety_incidents (driver_id, detected_at DESC);

CREATE TRIGGER trg_safety_incidents_updated_at
  BEFORE UPDATE ON public.safety_incidents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
