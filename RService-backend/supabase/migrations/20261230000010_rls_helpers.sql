-- Security-definer helper functions for Row Level Security (avoid recursive RLS)
CREATE OR REPLACE FUNCTION public.my_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_driver_of(target_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students
    WHERE user_id = target_student_id AND driver_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_student_of(target_driver_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students
    WHERE user_id = auth.uid() AND driver_id = target_driver_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_parent_of(target_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.parent_links
    WHERE student_id = target_student_id
      AND parent_id = auth.uid()
      AND status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(conv_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = conv_id AND user_id = auth.uid()
  );
$$;

-- Section 4 visibility matrix for locations:
-- - Self always allowed
-- - Student -> assigned driver only
-- - Driver -> all assigned students
-- - Parent -> approved linked children (plus fallback to child's assigned driver)
-- - Admin -> any driver
CREATE OR REPLACE FUNCTION public.can_view_location(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() = target_user_id
    OR (
      public.is_admin()
      AND EXISTS (SELECT 1 FROM public.drivers WHERE user_id = target_user_id)
    )
    OR public.is_student_of(target_user_id)
    OR public.is_driver_of(target_user_id)
    OR public.is_approved_parent_of(target_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.parent_links pl
      JOIN public.students s ON s.user_id = pl.student_id
      WHERE pl.parent_id = auth.uid()
        AND pl.status = 'approved'
        AND s.driver_id = target_user_id
    );
$$;

-- Attach profile role immutability trigger now that is_admin() exists
CREATE TRIGGER trg_profiles_guard_immutable
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_immutable_columns();
