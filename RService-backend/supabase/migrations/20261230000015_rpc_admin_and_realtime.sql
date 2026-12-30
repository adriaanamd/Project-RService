-- Admin dashboard metrics RPC
CREATE OR REPLACE FUNCTION public.admin_stats()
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
    'total_users', (SELECT count(*) FROM public.profiles),
    'students', (SELECT count(*) FROM public.students),
    'drivers', (SELECT count(*) FROM public.drivers),
    'parents', (SELECT count(*) FROM public.profiles WHERE role = 'parent'),
    'assigned_students', (SELECT count(*) FROM public.students WHERE driver_id IS NOT NULL),
    'active_drivers_sharing', (SELECT count(*) FROM public.drivers WHERE is_sharing_location = true),
    'ride_events_today', (SELECT count(*) FROM public.ride_events WHERE created_at::date = current_date),
    'pending_parent_links', (SELECT count(*) FROM public.parent_links WHERE status = 'pending')
  );
END;
$$;

-- Admin assigns or reassigns a student with capacity enforcement (fixes PHP API bug)
CREATE OR REPLACE FUNCTION public.admin_assign_student(p_student_id uuid, p_driver_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_driver uuid;
  v_max_students integer;
  v_current_count integer;
  v_conv_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT driver_id INTO v_prev_driver FROM public.students WHERE user_id = p_student_id;

  IF p_driver_id IS NOT NULL THEN
    SELECT max_students INTO v_max_students
    FROM public.drivers
    WHERE user_id = p_driver_id
    FOR UPDATE;

    IF v_max_students IS NULL THEN
      RAISE EXCEPTION 'Target driver not found';
    END IF;

    SELECT count(*) INTO v_current_count
    FROM public.students
    WHERE driver_id = p_driver_id AND user_id <> p_student_id;

    IF v_current_count >= v_max_students THEN
      RAISE EXCEPTION 'Target driver has reached max capacity (% students)', v_max_students;
    END IF;
  END IF;

  UPDATE public.students SET driver_id = p_driver_id WHERE user_id = p_student_id;

  IF v_prev_driver IS NOT NULL AND v_prev_driver IS DISTINCT FROM p_driver_id THEN
    DELETE FROM public.conversation_members cm
    USING public.conversations c
    WHERE cm.conversation_id = c.id AND cm.user_id = p_student_id AND c.driver_id = v_prev_driver;
  END IF;

  IF p_driver_id IS NOT NULL THEN
    SELECT id INTO v_conv_id
    FROM public.conversations
    WHERE driver_id = p_driver_id AND type = 'service_group';

    IF v_conv_id IS NOT NULL THEN
      INSERT INTO public.conversation_members (conversation_id, user_id)
      VALUES (v_conv_id, p_student_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (auth.uid(), 'admin.assign_student', p_student_id, jsonb_build_object('driver_id', p_driver_id));

  RETURN jsonb_build_object('student_id', p_student_id, 'driver_id', p_driver_id);
END;
$$;

-- Admin sets driver capacity
CREATE OR REPLACE FUNCTION public.admin_set_capacity(p_driver_id uuid, p_max_students integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_max_students < 1 OR p_max_students > 50 THEN
    RAISE EXCEPTION 'Capacity must be between 1 and 50';
  END IF;

  UPDATE public.drivers SET max_students = p_max_students WHERE user_id = p_driver_id;

  INSERT INTO public.audit_logs (actor_id, action, target_id, metadata)
  VALUES (auth.uid(), 'admin.set_capacity', p_driver_id, jsonb_build_object('max_students', p_max_students));

  RETURN jsonb_build_object('driver_id', p_driver_id, 'max_students', p_max_students);
END;
$$;

-- Enable Supabase Realtime publication on live tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.locations;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ride_events;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.parent_links;
  END IF;
END;
$$;
