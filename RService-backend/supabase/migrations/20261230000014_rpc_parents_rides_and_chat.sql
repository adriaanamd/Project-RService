-- Parent requests link to a student via User Code (Requirement A5/A6)
CREATE OR REPLACE FUNCTION public.request_parent_link(p_user_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student_id uuid;
  v_link_id uuid;
BEGIN
  IF public.my_role() <> 'parent' THEN
    RAISE EXCEPTION 'Only parents can request student links';
  END IF;

  SELECT user_id INTO v_student_id
  FROM public.students
  WHERE lower(user_code) = lower(trim(p_user_code));

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Student User Code not found';
  END IF;

  INSERT INTO public.parent_links (student_id, parent_id, status)
  VALUES (v_student_id, v_uid, 'pending')
  ON CONFLICT (student_id, parent_id)
  DO UPDATE SET status = CASE WHEN parent_links.status = 'rejected' THEN 'pending' ELSE parent_links.status END
  RETURNING id INTO v_link_id;

  INSERT INTO public.audit_logs (actor_id, action, target_id)
  VALUES (v_uid, 'parent.link_requested', v_student_id);

  RETURN jsonb_build_object('link_id', v_link_id, 'status', 'pending');
END;
$$;

-- Student or Admin approves/rejects parent link (Requirement A6)
CREATE OR REPLACE FUNCTION public.respond_parent_link(p_link_id uuid, p_decision public.parent_link_status)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_link public.parent_links%ROWTYPE;
BEGIN
  SELECT * INTO v_link FROM public.parent_links WHERE id = p_link_id;
  IF v_link.id IS NULL THEN
    RAISE EXCEPTION 'Parent link request not found';
  END IF;

  IF v_link.student_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to respond to this link request';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  UPDATE public.parent_links
  SET status = p_decision
  WHERE id = p_link_id;

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (v_uid, 'parent.link_' || p_decision::text, v_link.parent_id, jsonb_build_object('student_id', v_link.student_id));

  RETURN jsonb_build_object('link_id', p_link_id, 'status', p_decision);
END;
$$;

-- Return approved children and their service status for a parent
CREATE OR REPLACE FUNCTION public.get_my_children()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'link_id', pl.id,
        'status', pl.status,
        'student_id', s.user_id,
        'full_name', sp.full_name,
        'grade_section', s.grade_section,
        'user_code', s.user_code,
        'is_sharing_location', s.is_sharing_location,
        'is_absent_today', s.is_absent_today,
        'driver_id', s.driver_id,
        'driver_name', dp.full_name,
        'driver_plate', d.plate_number,
        'driver_body', d.body_number
      )
      ORDER BY sp.full_name
    ),
    '[]'::jsonb
  )
  FROM public.parent_links pl
  JOIN public.students s ON s.user_id = pl.student_id
  JOIN public.profiles sp ON sp.id = s.user_id
  LEFT JOIN public.drivers d ON d.user_id = s.driver_id
  LEFT JOIN public.profiles dp ON dp.id = d.user_id
  WHERE pl.parent_id = auth.uid();
$$;

-- Record Pick Up, Drop, or Absent event (Requirement R1 & M2)
CREATE OR REPLACE FUNCTION public.mark_ride_event(
  p_student_id uuid,
  p_type public.ride_event_type,
  p_note text DEFAULT NULL,
  p_client_created_at timestamptz DEFAULT NULL
)
RETURNS public.ride_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_driver_id uuid;
  v_event public.ride_events;
BEGIN
  IF p_type = 'absent' THEN
    IF v_uid <> p_student_id THEN
      RAISE EXCEPTION 'Students can only mark themselves absent';
    END IF;
    SELECT driver_id INTO v_driver_id FROM public.students WHERE user_id = p_student_id;
    IF v_driver_id IS NULL THEN
      RAISE EXCEPTION 'Student is not assigned to a service';
    END IF;
    UPDATE public.students
    SET is_absent_today = true, absent_date = current_date
    WHERE user_id = p_student_id;
  ELSE
    IF NOT public.is_driver_of(p_student_id) THEN
      RAISE EXCEPTION 'Only the assigned driver can mark Pick Up or Drop';
    END IF;
    v_driver_id := v_uid;
    IF p_type = 'pickup' THEN
      UPDATE public.students SET is_absent_today = false WHERE user_id = p_student_id;
    END IF;
  END IF;

  INSERT INTO public.ride_events (student_id, driver_id, type, note, client_created_at)
  VALUES (p_student_id, v_driver_id, p_type, p_note, p_client_created_at)
  RETURNING * INTO v_event;

  RETURN v_event;
END;
$$;

-- Create or fetch a direct conversation between driver and assigned student
CREATE OR REPLACE FUNCTION public.ensure_direct_conversation(p_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_driver_id uuid;
  v_conv_id uuid;
BEGIN
  IF v_uid = p_other_user_id THEN
    RAISE EXCEPTION 'Cannot create direct chat with yourself';
  END IF;

  IF public.is_driver_of(p_other_user_id) THEN
    v_driver_id := v_uid;
  ELSIF public.is_student_of(p_other_user_id) THEN
    v_driver_id := p_other_user_id;
  ELSE
    RAISE EXCEPTION 'Direct messaging is allowed only between a driver and assigned students';
  END IF;

  SELECT c.id INTO v_conv_id
  FROM public.conversations c
  JOIN public.conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = v_uid
  JOIN public.conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = p_other_user_id
  WHERE c.type = 'direct' AND c.driver_id = v_driver_id
  LIMIT 1;

  IF v_conv_id IS NULL THEN
    INSERT INTO public.conversations (driver_id, type, title)
    VALUES (v_driver_id, 'direct', NULL)
    RETURNING id INTO v_conv_id;

    INSERT INTO public.conversation_members (conversation_id, user_id)
    VALUES (v_conv_id, v_uid), (v_conv_id, p_other_user_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_conv_id;
END;
$$;

-- Toggle live location sharing and wipe coordinate when turned off (Requirement L5)
CREATE OR REPLACE FUNCTION public.toggle_location_sharing(p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role public.user_role := public.my_role();
BEGIN
  IF v_role = 'driver' THEN
    UPDATE public.drivers SET is_sharing_location = p_enabled WHERE user_id = v_uid;
  ELSIF v_role = 'student' THEN
    UPDATE public.students SET is_sharing_location = p_enabled WHERE user_id = v_uid;
  END IF;

  IF NOT p_enabled THEN
    DELETE FROM public.locations WHERE user_id = v_uid;
  END IF;

  RETURN jsonb_build_object('is_sharing_location', p_enabled);
END;
$$;
