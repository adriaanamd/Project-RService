-- Ephemeral rolling telemetry ring buffer (Data Privacy Act of 2012 compliant)
-- Samples expire automatically after 15 minutes and are purged via RPC.
CREATE TABLE public.telemetry_ring_samples (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  driver_id uuid NOT NULL REFERENCES public.drivers(user_id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reporter_role public.user_role NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
  speed_mps double precision CHECK (speed_mps IS NULL OR speed_mps >= 0),
  heading_deg double precision,
  accel_mps2 double precision,
  source text NOT NULL DEFAULT 'gps' CHECK (source IN ('gps', 'hybrid', 'simulated')),
  device_platform text NOT NULL DEFAULT 'unknown',
  recorded_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes')
);

CREATE INDEX idx_telemetry_ring_driver_time
  ON public.telemetry_ring_samples (driver_id, recorded_at DESC);

CREATE INDEX idx_telemetry_ring_expires_at
  ON public.telemetry_ring_samples (expires_at);
