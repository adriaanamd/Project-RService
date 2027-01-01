-- Admin lifecycle transitions, safety KPIs, and Realtime publication

CREATE OR REPLACE FUNCTION public.transition_safety_incident(
  p_incident_id uuid,
  p_next_status public.safety_incident_status,
  p_note text DEFAULT NULL
)
RETURNS public.safety_incidents
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_incident public.safety_incidents;
  v_kind public.safety_event_kind;
  v_note text := NULLIF(trim(COALESCE(p_note, '')), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_incident FROM public.safety_incidents WHERE id = p_incident_id FOR UPDATE;
  IF v_incident.id IS NULL THEN
    RAISE EXCEPTION 'Safety incident not found';
  END IF;

  UPDATE public.safety_incidents
  SET
    status = p_next_status,
    severity = CASE WHEN p_next_status = 'sos_active' THEN 'sos'::public.safety_severity ELSE severity END,
    braking_only_capped = CASE WHEN p_next_status = 'sos_active' THEN false ELSE braking_only_capped END,
    sos_triggered_at = CASE WHEN p_next_status = 'sos_active' THEN COALESCE(sos_triggered_at, now()) ELSE sos_triggered_at END,
    acknowledged_by = CASE WHEN p_next_status IN ('acknowledged', 'dispatched') THEN COALESCE(acknowledged_by, auth.uid()) ELSE acknowledged_by END,
    acknowledged_at = CASE WHEN p_next_status IN ('acknowledged', 'dispatched') THEN COALESCE(acknowledged_at, now()) ELSE acknowledged_at END,
    dispatched_at = CASE WHEN p_next_status = 'dispatched' THEN COALESCE(dispatched_at, now()) ELSE dispatched_at END,
    resolved_by = CASE WHEN p_next_status IN ('resolved', 'false_alarm') THEN auth.uid() ELSE resolved_by END,
    resolved_at = CASE WHEN p_next_status IN ('resolved', 'false_alarm') THEN now() ELSE resolved_at END,
    resolution_note = CASE WHEN p_next_status IN ('resolved', 'false_alarm') THEN COALESCE(v_note, resolution_note) ELSE resolution_note END
  WHERE id = p_incident_id
  RETURNING * INTO v_incident;

  v_kind := CASE p_next_status
    WHEN 'acknowledged' THEN 'admin_acknowledged'::public.safety_event_kind
    WHEN 'dispatched' THEN 'admin_dispatched'::public.safety_event_kind
    WHEN 'sos_active' THEN 'admin_escalated'::public.safety_event_kind
    WHEN 'resolved' THEN 'admin_resolved'::public.safety_event_kind
    WHEN 'false_alarm' THEN 'admin_false_alarm'::public.safety_event_kind
    ELSE 'score_updated'::public.safety_event_kind
  END;

  INSERT INTO public.safety_incident_events (incident_id, actor_id, kind, summary, metadata)
  VALUES (
    p_incident_id,
    auth.uid(),
    v_kind,
    COALESCE(v_note, format('Status changed to %s', p_next_status)),
    jsonb_build_object('next_status', p_next_status)
  );

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (
    auth.uid(),
    'safety.incident_transition',
    p_incident_id,
    jsonb_build_object('status', p_next_status, 'note', v_note)
  );

  IF p_next_status IN ('acknowledged', 'dispatched', 'resolved', 'false_alarm') THEN
    UPDATE public.safety_alerts
    SET acknowledged_at = COALESCE(acknowledged_at, now())
    WHERE incident_id = p_incident_id AND recipient_role = 'admin';
  END IF;

  RETURN v_incident;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_safety_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN jsonb_build_object(
    'active_sos', (
      SELECT count(*) FROM public.safety_incidents
      WHERE severity = 'sos' AND status IN ('sos_active', 'acknowledged', 'dispatched')
    ),
    'unacknowledged_sos', (
      SELECT count(*) FROM public.safety_incidents
      WHERE severity = 'sos' AND status = 'sos_active'
    ),
    'active_warnings', (
      SELECT count(*) FROM public.safety_incidents
      WHERE severity = 'warning' AND status IN ('warning', 'countdown')
    ),
    'pending_checkins', (
      SELECT count(*) FROM public.safety_checkins WHERE response = 'pending'
    ),
    'resolved_today', (
      SELECT count(*) FROM public.safety_incidents
      WHERE status IN ('resolved', 'false_alarm') AND resolved_at::date = current_date
    ),
    'occupants_at_risk', (
      SELECT COALESCE(sum(occupant_total), 0) FROM public.safety_incidents
      WHERE severity = 'sos' AND status IN ('sos_active', 'acknowledged', 'dispatched')
    )
  );
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.safety_incidents;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.safety_alerts;
  END IF;
END;
$$;
