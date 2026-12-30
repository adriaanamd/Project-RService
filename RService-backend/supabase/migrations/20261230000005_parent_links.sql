-- Parent-to-Student linking table with explicit approval status (Requirement A6)
CREATE TABLE public.parent_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(user_id) ON DELETE CASCADE,
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status public.parent_link_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_parent_student UNIQUE (student_id, parent_id)
);

CREATE INDEX idx_parent_links_parent ON public.parent_links(parent_id, status);
CREATE INDEX idx_parent_links_student ON public.parent_links(student_id, status);

CREATE TRIGGER trg_parent_links_updated_at
  BEFORE UPDATE ON public.parent_links
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
