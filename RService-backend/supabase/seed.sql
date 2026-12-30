-- RService Demo & Capstone Seed Data (Juan Dela Cruz, John Andrei King, Marianne Sylvia, Parent, Admin)
-- Passwords for all seeded accounts in local dev: RService2026!
DO $$
DECLARE
  v_admin_id uuid := '00000000-0000-0000-0000-000000000001';
  v_driver_id uuid := '00000000-0000-0000-0000-000000000002';
  v_student1_id uuid := '00000000-0000-0000-0000-000000000003';
  v_student2_id uuid := '00000000-0000-0000-0000-000000000004';
  v_parent_id uuid := '00000000-0000-0000-0000-000000000005';
  v_group_conv_id uuid;
  v_direct_conv_id uuid;
  v_pw text := extensions.crypt('RService2026!', extensions.gen_salt('bf'));
BEGIN
  INSERT INTO auth.users (
    id, instance_id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, aud, role,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token,
    email_change_confirm_status, is_sso_user, is_anonymous, is_super_admin,
    created_at, updated_at
  )
  VALUES
    (v_admin_id, '00000000-0000-0000-0000-000000000000', 'admin@rservice.rshs3.edu.ph', v_pw, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RService Coordinator"}', 'authenticated', 'authenticated', '', '', '', '', '', '', '', '', 0, false, false, false, now(), now()),
    (v_driver_id, '00000000-0000-0000-0000-000000000000', 'juan.delacruz@rservice.rshs3.edu.ph', v_pw, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Juan Dela Cruz"}', 'authenticated', 'authenticated', '', '', '', '', '', '', '', '', 0, false, false, false, now(), now()),
    (v_student1_id, '00000000-0000-0000-0000-000000000000', 'john.king@rservice.rshs3.edu.ph', v_pw, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"John Andrei King"}', 'authenticated', 'authenticated', '', '', '', '', '', '', '', '', 0, false, false, false, now(), now()),
    (v_student2_id, '00000000-0000-0000-0000-000000000000', 'marianne.sylvia@rservice.rshs3.edu.ph', v_pw, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Marianne Sylvia"}', 'authenticated', 'authenticated', '', '', '', '', '', '', '', '', 0, false, false, false, now(), now()),
    (v_parent_id, '00000000-0000-0000-0000-000000000000', 'parent.king@rservice.rshs3.edu.ph', v_pw, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Elena King"}', 'authenticated', 'authenticated', '', '', '', '', '', '', '', '', 0, false, false, false, now(), now())
  ON CONFLICT (id) DO UPDATE SET
    confirmation_token = COALESCE(auth.users.confirmation_token, ''),
    recovery_token = COALESCE(auth.users.recovery_token, ''),
    email_change_token_new = COALESCE(auth.users.email_change_token_new, ''),
    email_change = COALESCE(auth.users.email_change, ''),
    phone_change = COALESCE(auth.users.phone_change, ''),
    phone_change_token = COALESCE(auth.users.phone_change_token, ''),
    email_change_token_current = COALESCE(auth.users.email_change_token_current, ''),
    reauthentication_token = COALESCE(auth.users.reauthentication_token, ''),
    email_change_confirm_status = COALESCE(auth.users.email_change_confirm_status, 0),
    is_sso_user = COALESCE(auth.users.is_sso_user, false),
    is_anonymous = COALESCE(auth.users.is_anonymous, false),
    is_super_admin = COALESCE(auth.users.is_super_admin, false);

  INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  VALUES
    (v_admin_id, v_admin_id, v_admin_id::text, jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@rservice.rshs3.edu.ph'), 'email', now(), now(), now()),
    (v_driver_id, v_driver_id, v_driver_id::text, jsonb_build_object('sub', v_driver_id::text, 'email', 'juan.delacruz@rservice.rshs3.edu.ph'), 'email', now(), now(), now()),
    (v_student1_id, v_student1_id, v_student1_id::text, jsonb_build_object('sub', v_student1_id::text, 'email', 'john.king@rservice.rshs3.edu.ph'), 'email', now(), now(), now()),
    (v_student2_id, v_student2_id, v_student2_id::text, jsonb_build_object('sub', v_student2_id::text, 'email', 'marianne.sylvia@rservice.rshs3.edu.ph'), 'email', now(), now(), now()),
    (v_parent_id, v_parent_id, v_parent_id::text, jsonb_build_object('sub', v_parent_id::text, 'email', 'parent.king@rservice.rshs3.edu.ph'), 'email', now(), now(), now())
  ON CONFLICT DO NOTHING;

  INSERT INTO public.profiles (id, role, full_name, phone)
  VALUES
    (v_admin_id, 'admin', 'RService Coordinator', '+63 917 000 0001'),
    (v_driver_id, 'driver', 'Juan Dela Cruz', '+63 917 555 0102'),
    (v_student1_id, 'student', 'John Andrei King', '+63 917 555 0103'),
    (v_student2_id, 'student', 'Marianne Sylvia', '+63 917 555 0104'),
    (v_parent_id, 'parent', 'Elena King', '+63 917 555 0105')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.drivers (user_id, service_code, max_students, plate_number, body_number, is_sharing_location)
  VALUES (v_driver_id, '2023-LPt6u-d', 7, 'NAA 4821', 'RS-03', true)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.students (user_id, driver_id, grade_section, user_code, anon_id, is_sharing_location)
  VALUES
    (v_student1_id, v_driver_id, 'Grade 12 - STEM A', 'LPt6uzEFCAW', 'RSHS-JAK01', true),
    (v_student2_id, v_driver_id, 'Grade 11 - STEM B', 'MNS842KLQ9P', 'RSHS-MNS02', true)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.parent_links (student_id, parent_id, status)
  VALUES (v_student1_id, v_parent_id, 'approved')
  ON CONFLICT (student_id, parent_id) DO NOTHING;

  -- Seed coordinates near Regional Science High School III, East Kalayaan, Subic Bay Freeport
  INSERT INTO public.locations (user_id, lat, lng, accuracy, is_active)
  VALUES
    (v_driver_id, 14.8289, 120.3147, 8.5, true),
    (v_student1_id, 14.8264, 120.3095, 12.0, true),
    (v_student2_id, 14.8312, 120.3018, 10.0, true)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT id INTO v_group_conv_id
  FROM public.conversations
  WHERE driver_id = v_driver_id AND type = 'service_group';

  IF v_group_conv_id IS NOT NULL THEN
    INSERT INTO public.conversation_members (conversation_id, user_id)
    VALUES
      (v_group_conv_id, v_driver_id),
      (v_group_conv_id, v_student1_id),
      (v_group_conv_id, v_student2_id)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.messages (conversation_id, sender_id, body)
    VALUES (v_group_conv_id, v_driver_id, 'Good morning everyone! Departing Kalayaan gate in 10 minutes.')
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.conversations (id, driver_id, type)
  VALUES ('00000000-0000-0000-0000-000000000099', v_driver_id, 'direct')
  ON CONFLICT DO NOTHING;

  v_direct_conv_id := '00000000-0000-0000-0000-000000000099';

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES
    (v_direct_conv_id, v_driver_id),
    (v_direct_conv_id, v_student1_id)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.messages (conversation_id, sender_id, body, created_at)
  VALUES
    (v_direct_conv_id, v_student1_id, '🙅 I will not be riding today.', '2023-06-20T16:02:00+08:00'),
    (v_direct_conv_id, v_student1_id, '⌚ ETA?', '2023-06-20T16:02:10+08:00');

  INSERT INTO public.ride_events (student_id, driver_id, type, note, created_at)
  VALUES
    (v_student1_id, v_driver_id, 'pickup', 'Picked up at Rizal Hwy Stop', now() - interval '3 hours'),
    (v_student1_id, v_driver_id, 'drop', 'Dropped off at RSHS III Gate', now() - interval '2 hours'),
    (v_student2_id, v_driver_id, 'pickup', 'Picked up at Binictican', now() - interval '3 hours');

  INSERT INTO public.feedback (student_id, driver_id, comment, rating)
  VALUES (v_student1_id, v_driver_id, 'The drive is fine and smooth, I was able to sleep during the drive.', 5);
END;
$$;
