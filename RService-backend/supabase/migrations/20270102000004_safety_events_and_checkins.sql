-- Immutable timeline events for each safety incident and driver/chaperone check-in prompts
CREATE TABLE public.safety_incident_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES public.safety_incidents(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  kind public.safety_event_kind NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_safety_incident_events_incident_time
  ON public.safety_incident_events (incident_id, created_at ASC);

CREATE TABLE public.safety_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES public.safety_incidents(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.drivers(user_id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  response public.safety_checkin_response NOT NULL DEFAULT 'pending',
  note text,
  deadline_at timestamptz NOT NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_safety_checkins_pending_deadline
  ON public.safety_checkins (response, deadline_at)
  WHERE response = 'pending';

CREATE INDEX idx_safety_checkins_incident
  ON public.safety_checkins (incident_id);
