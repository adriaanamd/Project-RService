-- Enable RLS on tracking, ride events, chat, feedback, devices, consents, and audit logs
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ride_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- LOCATIONS POLICIES
CREATE POLICY locations_select_scoped ON public.locations
  FOR SELECT USING (public.can_view_location(user_id));

CREATE POLICY locations_insert_self ON public.locations
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY locations_update_self ON public.locations
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY locations_delete_self ON public.locations
  FOR DELETE USING (user_id = auth.uid() OR public.is_admin());

-- RIDE_EVENTS POLICIES
CREATE POLICY ride_events_select_scoped ON public.ride_events
  FOR SELECT USING (
    student_id = auth.uid()
    OR driver_id = auth.uid()
    OR public.is_admin()
    OR public.is_approved_parent_of(student_id)
  );

-- Driver inserts pickup/drop for assigned students; student can insert absent for self
CREATE POLICY ride_events_insert_scoped ON public.ride_events
  FOR INSERT WITH CHECK (
    (driver_id = auth.uid() AND public.is_driver_of(student_id) AND type IN ('pickup', 'drop'))
    OR (student_id = auth.uid() AND public.is_student_of(driver_id) AND type = 'absent')
  );

-- CONVERSATIONS & MEMBERS & MESSAGES POLICIES
CREATE POLICY conversations_select_member ON public.conversations
  FOR SELECT USING (public.is_conversation_member(id) OR public.is_admin());

CREATE POLICY conversation_members_select_member ON public.conversation_members
  FOR SELECT USING (public.is_conversation_member(conversation_id) OR public.is_admin());

CREATE POLICY messages_select_member ON public.messages
  FOR SELECT USING (public.is_conversation_member(conversation_id) OR public.is_admin());

CREATE POLICY messages_insert_member ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND public.is_conversation_member(conversation_id)
  );

-- FEEDBACK POLICIES (service members & admin can read; assigned students can submit)
CREATE POLICY feedback_select_service ON public.feedback
  FOR SELECT USING (
    student_id = auth.uid()
    OR driver_id = auth.uid()
    OR public.is_student_of(driver_id)
    OR public.is_admin()
  );

CREATE POLICY feedback_insert_student ON public.feedback
  FOR INSERT WITH CHECK (
    student_id = auth.uid()
    AND public.is_student_of(driver_id)
  );

-- DEVICE TOKENS POLICIES
CREATE POLICY device_tokens_manage_own ON public.device_tokens
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- CONSENTS POLICIES
CREATE POLICY consents_select_own_or_admin ON public.consents
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY consents_insert_own ON public.consents
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- AUDIT LOGS POLICIES (admin read only; inserts happen via security definer RPCs/functions)
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT USING (public.is_admin());
