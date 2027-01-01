-- Safety incident operational RPCs: idempotent upsert, check-in response, and TTL purge

CREATE OR REPLACE FUNCTION public.upsert_safety_incident(
  p_driver_id uuid,
  p_reported_by_user_id uuid,
  p_dedup_key text,
  p_incident_type public.safety_incident_type,
  p_severity public.safety_severity,
  p_status public.safety_incident_status,
  p_risk_score numeric,
  p_confidence numeric,
  p_braking_only_capped boolean,
  p_summary text,
  p_lat double precision,
  p_lng double precision,
  p_speed_kmh double precision,
  p_heading double precision,
  p_occupant_driver_count integer,
  p_occupant_student_count integer,
  p_occupant_teacher_count integer,
  p_corridor_context jsonb,
  p_evidence jsonb,
  p_telemetry_snapshot jsonb,
  p_cohort_summary jsonb,
  p_source_platform text DEFAULT 'gps_heuristic',
  p_is_simulation boolean DEFAULT false,
  p_checkin_deadline_at timestamptz DEFAULT NULL
)
RETURNS public.safety_incidents
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_severity public.safety_severity := p_severity;
  v_status public.safety_incident_status := p_status;
  v_score numeric := LEAST(100, GREATEST(0, COALESCE(p_risk_score, 0)));
  v_row public.safety_incidents;
  v_existed boolean := false;
BEGIN
  -- Hard server-side safety invariant: braking-only events NEVER auto-escalate to SOS
  IF p_incident_type = 'sudden_braking' AND p_braking_only_capped = true THEN
    v_severity := 'warning';
    IF v_status IN ('sos_active', 'countdown') THEN
      v_status := 'warning';
    END IF;
    v_score := LEAST(v_score, 69);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.safety_incidents
    WHERE driver_id = p_driver_id
      AND dedup_key = p_dedup_key
      AND status IN ('warning', 'countdown', 'sos_active', 'acknowledged', 'dispatched')
  ) INTO v_existed;

  INSERT INTO public.safety_incidents (
    driver_id,
    reported_by_user_id,
    dedup_key,
    incident_type,
    severity,
    status,
    risk_score,
    peak_risk_score,
    confidence,
    braking_only_capped,
    summary,
    lat,
    lng,
    speed_kmh,
    heading,
    occupant_driver_count,
    occupant_student_count,
    occupant_teacher_count,
    corridor_context,
    evidence,
    telemetry_snapshot,
    cohort_summary,
    source_platform,
    is_simulation,
    checkin_deadline_at,
    sos_triggered_at
  )
  VALUES (
    p_driver_id,
    p_reported_by_user_id,
    p_dedup_key,
    p_incident_type,
    v_severity,
    v_status,
    v_score,
    v_score,
    LEAST(1, GREATEST(0, COALESCE(p_confidence, 0))),
    COALESCE(p_braking_only_capped, false),
    p_summary,
    p_lat,
    p_lng,
    p_speed_kmh,
    p_heading,
    GREATEST(0, COALESCE(p_occupant_driver_count, 1)),
    GREATEST(0, COALESCE(p_occupant_student_count, 0)),
    GREATEST(0, COALESCE(p_occupant_teacher_count, 0)),
    COALESCE(p_corridor_context, '{}'::jsonb),
    COALESCE(p_evidence, '[]'::jsonb),
    COALESCE(p_telemetry_snapshot, '[]'::jsonb),
    COALESCE(p_cohort_summary, '{}'::jsonb),
    COALESCE(p_source_platform, 'gps_heuristic'),
    COALESCE(p_is_simulation, false),
    p_checkin_deadline_at,
    CASE WHEN v_severity = 'sos' AND v_status = 'sos_active' THEN now() ELSE NULL END
  )
  ON CONFLICT (driver_id, dedup_key)
    WHERE status IN ('warning', 'countdown', 'sos_active', 'acknowledged', 'dispatched')
  DO UPDATE SET
    severity = CASE
      WHEN EXCLUDED.severity = 'sos' OR public.safety_incidents.severity = 'sos'
        THEN CASE WHEN EXCLUDED.braking_only_capped AND public.safety_incidents.incident_type = 'sudden_braking' THEN 'warning'::public.safety_severity ELSE 'sos'::public.safety_severity END
      WHEN EXCLUDED.severity = 'warning' OR public.safety_incidents.severity = 'warning'
        THEN 'warning'::public.safety_severity
      ELSE EXCLUDED.severity
    END,
    status = CASE
      WHEN public.safety_incidents.status IN ('acknowledged', 'dispatched') THEN public.safety_incidents.status
      WHEN EXCLUDED.status = 'sos_active' THEN 'sos_active'::public.safety_incident_status
      WHEN EXCLUDED.status = 'countdown' AND public.safety_incidents.status = 'warning' THEN 'countdown'::public.safety_incident_status
      ELSE public.safety_incidents.status
    END,
    risk_score = EXCLUDED.risk_score,
    peak_risk_score = GREATEST(public.safety_incidents.peak_risk_score, EXCLUDED.risk_score),
    confidence = GREATEST(public.safety_incidents.confidence, EXCLUDED.confidence),
    braking_only_capped = EXCLUDED.braking_only_capped,
    summary = EXCLUDED.summary,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    speed_kmh = EXCLUDED.speed_kmh,
    heading = EXCLUDED.heading,
    occupant_student_count = GREATEST(public.safety_incidents.occupant_student_count, EXCLUDED.occupant_student_count),
    occupant_teacher_count = GREATEST(public.safety_incidents.occupant_teacher_count, EXCLUDED.occupant_teacher_count),
    corridor_context = EXCLUDED.corridor_context,
    evidence = EXCLUDED.evidence,
    telemetry_snapshot = EXCLUDED.telemetry_snapshot,
    cohort_summary = EXCLUDED.cohort_summary,
    checkin_deadline_at = COALESCE(public.safety_incidents.checkin_deadline_at, EXCLUDED.checkin_deadline_at),
    sos_triggered_at = COALESCE(
      public.safety_incidents.sos_triggered_at,
      CASE WHEN EXCLUDED.severity = 'sos' AND EXCLUDED.status = 'sos_active' THEN now() ELSE NULL END
    )
  RETURNING * INTO v_row;

  INSERT INTO public.safety_incident_events (incident_id, actor_id, kind, summary, metadata)
  VALUES (
    v_row.id,
    p_reported_by_user_id,
    CASE
      WHEN p_incident_type = 'manual_sos' AND NOT v_existed THEN 'manual_sos_triggered'::public.safety_event_kind
      WHEN p_braking_only_capped AND NOT v_existed THEN 'braking_capped'::public.safety_event_kind
      WHEN v_existed THEN 'score_updated'::public.safety_event_kind
      ELSE 'detected'::public.safety_event_kind
    END,
    p_summary,
    jsonb_build_object(
      'risk_score', v_row.risk_score,
      'severity', v_row.severity,
      'braking_only_capped', v_row.braking_only_capped
    )
  );

  IF NOT v_existed THEN
    INSERT INTO public.safety_alerts (incident_id, recipient_role, severity, title, message, channel)
    VALUES (
      v_row.id,
      'admin',
      v_row.severity,
      CASE
        WHEN v_row.severity = 'sos' THEN 'SOS: Immediate Safety Response Required'
        ELSE 'Safety Warning Detected'
      END,
      p_summary,
      CASE WHEN v_row.severity = 'sos' THEN 'both' ELSE 'in_app' END
    );
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_safety_checkin(
  p_incident_id uuid,
  p_response public.safety_checkin_response,
  p_note text DEFAULT NULL
)
RETURNS public.safety_incidents
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_incident public.safety_incidents;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_incident FROM public.safety_incidents WHERE id = p_incident_id FOR UPDATE;
  IF v_incident.id IS NULL THEN
    RAISE EXCEPTION 'Safety incident not found';
  END IF;

  IF NOT (v_incident.driver_id = v_uid OR public.is_student_of(v_incident.driver_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized to respond to this check-in';
  END IF;

  UPDATE public.safety_checkins
  SET response = p_response,
      note = NULLIF(trim(COALESCE(p_note, '')), ''),
      responded_at = now()
  WHERE incident_id = p_incident_id
    AND response = 'pending';

  IF p_response = 'safe' AND v_incident.status IN ('warning', 'countdown') THEN
    UPDATE public.safety_incidents
    SET status = 'resolved',
        resolved_by = v_uid,
        resolved_at = now(),
        resolution_note = COALESCE(NULLIF(trim(COALESCE(p_note, '')), ''), 'Driver confirmed all occupants safe')
    WHERE id = p_incident_id
    RETURNING * INTO v_incident;

    INSERT INTO public.safety_incident_events (incident_id, actor_id, kind, summary)
    VALUES (p_incident_id, v_uid, 'checkin_confirmed_safe', 'Occupants confirmed safe during check-in');
  ELSIF p_response IN ('need_help', 'timeout') THEN
    UPDATE public.safety_incidents
    SET severity = 'sos',
        status = CASE WHEN status IN ('acknowledged', 'dispatched') THEN status ELSE 'sos_active' END,
        sos_triggered_at = COALESCE(sos_triggered_at, now())
    WHERE id = p_incident_id
    RETURNING * INTO v_incident;

    INSERT INTO public.safety_incident_events (incident_id, actor_id, kind, summary)
    VALUES (
      p_incident_id,
      v_uid,
      CASE WHEN p_response = 'timeout' THEN 'checkin_timeout_sos'::public.safety_event_kind ELSE 'manual_sos_triggered'::public.safety_event_kind END,
      CASE WHEN p_response = 'timeout' THEN 'Check-in countdown expired — SOS escalated to administrators' ELSE 'Occupant requested urgent SOS assistance' END
    );

    INSERT INTO public.safety_alerts (incident_id, recipient_role, severity, title, message, channel)
    VALUES (
      p_incident_id,
      'admin',
      'sos',
      'SOS Escalated: Unresponsive or Help Requested',
      v_incident.summary,
      'both'
    );
  END IF;

  RETURN v_incident;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_expired_telemetry_samples()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  DELETE FROM public.telemetry_ring_samples WHERE expires_at <= now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
