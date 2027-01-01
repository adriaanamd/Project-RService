-- Enable Row Level Security on all safety incident tracking tables (default deny)
ALTER TABLE public.safety_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry_ring_samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_incident_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_alerts ENABLE ROW LEVEL SECURITY;

-- Helper: true when the authenticated parent has an approved child assigned to target driver
CREATE OR REPLACE FUNCTION public.is_parent_of_driver(target_driver_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parent_links pl
    JOIN public.students s ON s.user_id = pl.student_id
    WHERE pl.parent_id = auth.uid()
      AND pl.status = 'approved'
      AND s.driver_id = target_driver_id
  );
$$;

-- SAFETY_INCIDENTS: admin full read; driver reads own shuttle; approved parent reads sanitized shuttle incident status via Edge Function
CREATE POLICY safety_incidents_select_scoped ON public.safety_incidents
  FOR SELECT USING (
    public.is_admin()
    OR driver_id = auth.uid()
    OR (
      status IN ('sos_active', 'acknowledged', 'dispatched', 'resolved')
      AND public.is_parent_of_driver(driver_id)
    )
  );

-- Insert/update happen via security-definer RPCs or service-role Edge Function only

-- TELEMETRY_RING_SAMPLES: minors' transient coordinates are never visible to other passengers or public
CREATE POLICY telemetry_ring_select_admin_or_self ON public.telemetry_ring_samples
  FOR SELECT USING (
    public.is_admin()
    OR reporter_user_id = auth.uid()
    OR driver_id = auth.uid()
  );

CREATE POLICY telemetry_ring_insert_self ON public.telemetry_ring_samples
  FOR INSERT WITH CHECK (
    reporter_user_id = auth.uid()
    AND (
      driver_id = auth.uid()
      OR public.is_student_of(driver_id)
    )
  );

-- SAFETY_INCIDENT_EVENTS: admin & shuttle driver only
CREATE POLICY safety_incident_events_select_scoped ON public.safety_incident_events
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.safety_incidents si
      WHERE si.id = incident_id AND si.driver_id = auth.uid()
    )
  );

-- SAFETY_CHECKINS: admin, driver, or target user
CREATE POLICY safety_checkins_select_scoped ON public.safety_checkins
  FOR SELECT USING (
    public.is_admin()
    OR driver_id = auth.uid()
    OR target_user_id = auth.uid()
  );

-- SAFETY_ALERTS: admin sees admin alerts; recipient sees own alerts
CREATE POLICY safety_alerts_select_scoped ON public.safety_alerts
  FOR SELECT USING (
    (public.is_admin() AND recipient_role = 'admin')
    OR recipient_user_id = auth.uid()
  );

CREATE POLICY safety_alerts_update_ack ON public.safety_alerts
  FOR UPDATE USING (
    (public.is_admin() AND recipient_role = 'admin')
    OR recipient_user_id = auth.uid()
  )
  WITH CHECK (
    (public.is_admin() AND recipient_role = 'admin')
    OR recipient_user_id = auth.uid()
  );
