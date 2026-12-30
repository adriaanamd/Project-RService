-- Masked lookup RPCs for Service Code and User Code with audit trail (prevents table enumeration)
CREATE TABLE IF NOT EXISTS public.code_lookup_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lookup_kind text NOT NULL CHECK (lookup_kind IN ('service_code', 'user_code')),
  attempted_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.code_lookup_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_code_lookup_actor_time
  ON public.code_lookup_attempts(actor_id, attempted_at DESC);

CREATE OR REPLACE FUNCTION public.lookup_service_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_recent_attempts integer;
  v_driver_name text;
  v_max integer;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT count(*) INTO v_recent_attempts
  FROM public.code_lookup_attempts
  WHERE actor_id = v_uid
    AND lookup_kind = 'service_code'
    AND attempted_at > now() - interval '1 minute';

  IF v_recent_attempts >= 10 THEN
    RAISE EXCEPTION 'Too many lookup attempts; please wait a minute';
  END IF;

  INSERT INTO public.code_lookup_attempts (actor_id, lookup_kind)
  VALUES (v_uid, 'service_code');

  SELECT p.full_name, d.max_students,
         (SELECT count(*) FROM public.students s WHERE s.driver_id = d.user_id)
  INTO v_driver_name, v_max, v_count
  FROM public.drivers d
  JOIN public.profiles p ON p.id = d.user_id
  WHERE lower(d.service_code) = lower(trim(p_code));

  IF v_driver_name IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'driver_name', v_driver_name,
    'slots_available', GREATEST(v_max - v_count, 0)
  );
END;
$$;
