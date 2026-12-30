-- Complete sign-up RPC (Requirement A1: blocks admin role selection/injection)
CREATE OR REPLACE FUNCTION public.complete_signup(
  p_role public.user_role,
  p_full_name text,
  p_grade_section text DEFAULT NULL,
  p_service_code text DEFAULT NULL,
  p_student_user_code text DEFAULT NULL,
  p_plate_number text DEFAULT NULL,
  p_body_number text DEFAULT NULL,
  p_is_minor boolean DEFAULT false,
  p_guardian_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_driver_id uuid;
  v_max_students integer;
  v_current_count integer;
  v_student_id uuid;
  v_conv_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_role = 'admin' THEN
    RAISE EXCEPTION 'Admin role cannot be self-assigned';
  END IF;

  INSERT INTO public.profiles (id, role, full_name)
  VALUES (v_uid, p_role, trim(p_full_name))
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;

  -- Record Data Privacy Act of 2012 consent
  INSERT INTO public.consents (user_id, type, is_minor, guardian_name)
  VALUES (
    v_uid,
    CASE WHEN p_is_minor THEN 'guardian_consent'::public.consent_type ELSE 'privacy_notice'::public.consent_type END,
    p_is_minor,
    NULLIF(trim(COALESCE(p_guardian_name, '')), '')
  );

  IF p_role = 'driver' THEN
    INSERT INTO public.drivers (user_id, plate_number, body_number)
    VALUES (v_uid, NULLIF(trim(COALESCE(p_plate_number, '')), ''), NULLIF(trim(COALESCE(p_body_number, '')), ''))
    ON CONFLICT (user_id) DO NOTHING;

  ELSIF p_role = 'student' THEN
    IF NULLIF(trim(COALESCE(p_service_code, '')), '') IS NOT NULL THEN
      SELECT user_id, max_students INTO v_driver_id, v_max_students
      FROM public.drivers
      WHERE lower(service_code) = lower(trim(p_service_code))
      FOR UPDATE;

      IF v_driver_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Service Code';
      END IF;

      SELECT count(*) INTO v_current_count
      FROM public.students
      WHERE driver_id = v_driver_id;

      IF v_current_count >= v_max_students THEN
        RAISE EXCEPTION 'Service has reached maximum capacity';
      END IF;
    END IF;

    INSERT INTO public.students (user_id, driver_id, grade_section)
    VALUES (v_uid, v_driver_id, COALESCE(trim(p_grade_section), ''))
    ON CONFLICT (user_id) DO NOTHING;

    IF v_driver_id IS NOT NULL THEN
      SELECT id INTO v_conv_id
      FROM public.conversations
      WHERE driver_id = v_driver_id AND type = 'service_group';

      IF v_conv_id IS NOT NULL THEN
        INSERT INTO public.conversation_members (conversation_id, user_id)
        VALUES (v_conv_id, v_uid)
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;

  ELSIF p_role = 'parent' THEN
    IF NULLIF(trim(COALESCE(p_student_user_code, '')), '') IS NOT NULL THEN
      SELECT user_id INTO v_student_id
      FROM public.students
      WHERE lower(user_code) = lower(trim(p_student_user_code));

      IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Student ID not found';
      END IF;

      INSERT INTO public.parent_links (student_id, parent_id, status)
      VALUES (v_student_id, v_uid, 'pending')
      ON CONFLICT (student_id, parent_id) DO NOTHING;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (v_uid, 'user.signup_completed', v_uid, jsonb_build_object('role', p_role));

  RETURN jsonb_build_object('user_id', v_uid, 'role', p_role);
END;
$$;

-- Join a service with row-level lock on driver capacity (Requirement A4)
CREATE OR REPLACE FUNCTION public.join_service(p_service_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_driver_id uuid;
  v_max_students integer;
  v_current_count integer;
  v_conv_id uuid;
BEGIN
  IF public.my_role() <> 'student' THEN
    RAISE EXCEPTION 'Only students can join a service';
  END IF;

  SELECT user_id, max_students INTO v_driver_id, v_max_students
  FROM public.drivers
  WHERE lower(service_code) = lower(trim(p_service_code))
  FOR UPDATE;

  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'Service Code not found';
  END IF;

  SELECT count(*) INTO v_current_count
  FROM public.students
  WHERE driver_id = v_driver_id AND user_id <> v_uid;

  IF v_current_count >= v_max_students THEN
    RAISE EXCEPTION 'This service is full';
  END IF;

  UPDATE public.students
  SET driver_id = v_driver_id
  WHERE user_id = v_uid;

  SELECT id INTO v_conv_id
  FROM public.conversations
  WHERE driver_id = v_driver_id AND type = 'service_group';

  IF v_conv_id IS NOT NULL THEN
    INSERT INTO public.conversation_members (conversation_id, user_id)
    VALUES (v_conv_id, v_uid)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (v_uid, 'student.joined_service', v_driver_id, jsonb_build_object('service_code', p_service_code));

  RETURN jsonb_build_object('driver_id', v_driver_id, 'joined', true);
END;
$$;

-- Leave current service while preserving ride history (Requirement A7 & L5)
CREATE OR REPLACE FUNCTION public.leave_service()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_driver_id uuid;
BEGIN
  SELECT driver_id INTO v_driver_id FROM public.students WHERE user_id = v_uid;

  IF v_driver_id IS NULL THEN
    RETURN jsonb_build_object('left', false, 'reason', 'not_assigned');
  END IF;

  UPDATE public.students
  SET driver_id = NULL, is_sharing_location = false, is_absent_today = false
  WHERE user_id = v_uid;

  DELETE FROM public.locations WHERE user_id = v_uid;

  -- Remove from service conversations immediately to revoke chat & Realtime access
  DELETE FROM public.conversation_members cm
  USING public.conversations c
  WHERE cm.conversation_id = c.id
    AND cm.user_id = v_uid
    AND c.driver_id = v_driver_id;

  INSERT INTO public.audit_logs (actor_id, action, target_id)
  VALUES (v_uid, 'student.left_service', v_driver_id);

  RETURN jsonb_build_object('left', true, 'previous_driver_id', v_driver_id);
END;
$$;

-- Fetch assigned driver info for current student
CREATE OR REPLACE FUNCTION public.get_my_driver()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'driver_id', d.user_id,
        'full_name', p.full_name,
        'phone', p.phone,
        'service_code', d.service_code,
        'plate_number', d.plate_number,
        'body_number', d.body_number,
        'max_students', d.max_students,
        'is_sharing_location', d.is_sharing_location
      )
      FROM public.students s
      JOIN public.drivers d ON d.user_id = s.driver_id
      JOIN public.profiles p ON p.id = d.user_id
      WHERE s.user_id = auth.uid()
    ),
    'null'::jsonb
  );
$$;
