-- Admin and guardian safety alerts + optional chaperone/onboard headcount on drivers
CREATE TABLE public.safety_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES public.safety_incidents(id) ON DELETE CASCADE,
  recipient_role public.user_role NOT NULL,
  recipient_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  severity public.safety_severity NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'push', 'both')),
  acknowledged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_safety_alerts_recipient_time
  ON public.safety_alerts (recipient_role, recipient_user_id, created_at DESC);

CREATE INDEX idx_safety_alerts_incident
  ON public.safety_alerts (incident_id);

-- Track chaperones/teachers and optional onboard student override without altering user_role enum
ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS chaperone_count integer NOT NULL DEFAULT 0
    CHECK (chaperone_count BETWEEN 0 AND 10),
  ADD COLUMN IF NOT EXISTS onboard_students_override integer
    CHECK (onboard_students_override IS NULL OR onboard_students_override BETWEEN 0 AND 60);
