-- Enable RLS on core user/role tables (default deny)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_links ENABLE ROW LEVEL SECURITY;

-- Guard immutable driver/student/parent_link columns on direct client UPDATE
CREATE OR REPLACE FUNCTION public.guard_driver_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) NOT IN ('service_role', 'postgres') AND NOT public.is_admin() THEN
    IF NEW.max_students IS DISTINCT FROM OLD.max_students THEN
      RAISE EXCEPTION 'Only admin can update max_students';
    END IF;
    IF NEW.service_code IS DISTINCT FROM OLD.service_code THEN
      RAISE EXCEPTION 'Service code cannot be modified directly';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_drivers_guard_immutable
  BEFORE UPDATE ON public.drivers
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_driver_immutable_columns();

CREATE OR REPLACE FUNCTION public.guard_student_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) NOT IN ('service_role', 'postgres') AND NOT public.is_admin() THEN
    IF NEW.driver_id IS DISTINCT FROM OLD.driver_id THEN
      RAISE EXCEPTION 'Use join_service or leave_service RPC to change service';
    END IF;
    IF NEW.user_code IS DISTINCT FROM OLD.user_code OR NEW.anon_id IS DISTINCT FROM OLD.anon_id THEN
      RAISE EXCEPTION 'User code and anon_id are immutable';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_students_guard_immutable
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_student_immutable_columns();

-- PROFILES POLICIES
CREATE POLICY profiles_select_scoped ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_admin()
    OR public.is_driver_of(id)
    OR public.is_student_of(id)
    OR public.is_approved_parent_of(id)
    OR EXISTS (
      SELECT 1 FROM public.parent_links pl
      WHERE pl.student_id = auth.uid() AND pl.parent_id = profiles.id
    )
    OR EXISTS (
      SELECT 1 FROM public.students s1
      JOIN public.students s2 ON s1.driver_id = s2.driver_id
      WHERE s1.user_id = auth.uid() AND s2.user_id = profiles.id AND s1.driver_id IS NOT NULL
    )
  );

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- DRIVERS POLICIES
CREATE POLICY drivers_select_scoped ON public.drivers
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.is_student_of(user_id)
    OR EXISTS (
      SELECT 1 FROM public.parent_links pl
      JOIN public.students s ON s.user_id = pl.student_id
      WHERE pl.parent_id = auth.uid() AND pl.status = 'approved' AND s.driver_id = drivers.user_id
    )
  );

CREATE POLICY drivers_update_own_or_admin ON public.drivers
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- STUDENTS POLICIES
CREATE POLICY students_select_scoped ON public.students
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.is_driver_of(user_id)
    OR public.is_approved_parent_of(user_id)
  );

CREATE POLICY students_update_own_or_admin ON public.students
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- PARENT_LINKS POLICIES
CREATE POLICY parent_links_select_scoped ON public.parent_links
  FOR SELECT USING (
    parent_id = auth.uid()
    OR student_id = auth.uid()
    OR public.is_admin()
  );
