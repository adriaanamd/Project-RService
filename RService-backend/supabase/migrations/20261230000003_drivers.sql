-- Generate a Capstone-style unique Service Code (e.g. 2023-LPt6u-d)
CREATE OR REPLACE FUNCTION public.generate_service_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  part1 text := '';
  part2 text := '';
  candidate text;
  i integer;
BEGIN
  LOOP
    part1 := '';
    FOR i IN 1..5 LOOP
      part1 := part1 || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    part2 := substr(chars, floor(random() * length(chars) + 1)::int, 1);
    candidate := 'RS-' || part1 || '-' || part2;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.drivers WHERE service_code = candidate);
  END LOOP;
  RETURN candidate;
END;
$$;

-- Driver extension table (default capacity 7 per Capstone/API spec)
CREATE TABLE public.drivers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_code text NOT NULL UNIQUE DEFAULT public.generate_service_code(),
  max_students integer NOT NULL DEFAULT 7 CHECK (max_students > 0 AND max_students <= 50),
  plate_number text,
  body_number text,
  is_sharing_location boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_drivers_updated_at
  BEFORE UPDATE ON public.drivers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-create a single service_group conversation whenever a driver record is created
CREATE OR REPLACE FUNCTION public.create_driver_group_conversation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id uuid;
BEGIN
  INSERT INTO public.conversations (driver_id, type, title)
  VALUES (NEW.user_id, 'service_group', 'Service')
  RETURNING id INTO v_conv_id;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (v_conv_id, NEW.user_id)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;
