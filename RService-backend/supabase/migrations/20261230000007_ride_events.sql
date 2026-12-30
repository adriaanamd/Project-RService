-- Append-only ride activity log (Pick Up, Drop, Absent)
CREATE TABLE public.ride_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(user_id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.drivers(user_id) ON DELETE CASCADE,
  type public.ride_event_type NOT NULL,
  note text,
  client_created_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ride_events_driver_created ON public.ride_events(driver_id, created_at DESC);
CREATE INDEX idx_ride_events_student_created ON public.ride_events(student_id, created_at DESC);
