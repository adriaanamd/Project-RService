-- Generate short random User Code for parent linking (Requirement A5)
CREATE OR REPLACE FUNCTION public.generate_user_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i integer;
BEGIN
  LOOP
    code := 'STU-';
    FOR i IN 1..6 LOOP
      code := code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.students WHERE user_code = code);
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_anon_id()
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN 'RSHS-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));
END;
$$;

-- Student extension table
CREATE TABLE public.students (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  driver_id uuid REFERENCES public.drivers(user_id) ON DELETE SET NULL,
  grade_section text NOT NULL DEFAULT '',
  user_code text NOT NULL UNIQUE DEFAULT public.generate_user_code(),
  anon_id text NOT NULL UNIQUE DEFAULT public.generate_anon_id(),
  is_sharing_location boolean NOT NULL DEFAULT false,
  is_absent_today boolean NOT NULL DEFAULT false,
  absent_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_students_driver_id ON public.students(driver_id);

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
