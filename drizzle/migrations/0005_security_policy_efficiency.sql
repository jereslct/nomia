-- Preserve policy semantics while removing duplicate evaluation and overlapping policies.
DO $$ DECLARE t text; c text; p record; using_expr text; check_expr text; BEGIN
 FOREACH t IN ARRAY ARRAY['user_roles','attendance_records','locations','qr_codes','profiles','absences','employee_documents','pay_stubs','vacation_requests','employee_assignments','vacation_balances','work_shifts','evaluation_templates','performance_evaluations','security_audit_events'] LOOP
  FOREACH c IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
   SELECT string_agg('('||coalesce(qual,'true')||')',' OR '),string_agg('('||coalesce(with_check,qual,'true')||')',' OR ') INTO using_expr,check_expr FROM pg_policies WHERE schemaname='public' AND tablename=t AND roles=ARRAY['authenticated']::name[] AND cmd IN (c,'ALL');
   IF using_expr IS NOT NULL THEN
    using_expr:=replace(using_expr,'auth.uid()','(select auth.uid())');check_expr:=replace(check_expr,'auth.uid()','(select auth.uid())');
    IF c='INSERT' THEN EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK(%s)','secure_'||lower(c),t,check_expr);
    ELSIF c='UPDATE' THEN EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING(%s) WITH CHECK(%s)','secure_'||lower(c),t,using_expr,check_expr);
    ELSE EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO authenticated USING(%s)','secure_'||lower(c),t,c,using_expr);END IF;
   END IF;
  END LOOP;
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=t AND roles=ARRAY['authenticated']::name[] AND policyname NOT LIKE 'secure_%' LOOP EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,t);END LOOP;
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS security_attendance_location ON public.attendance_records(location_id);
CREATE INDEX IF NOT EXISTS security_attendance_qr ON public.attendance_records(qr_code_id);
CREATE INDEX IF NOT EXISTS security_assignments_org ON public.employee_assignments(organization_id);
CREATE INDEX IF NOT EXISTS security_assignments_location ON public.employee_assignments(location_id);
CREATE INDEX IF NOT EXISTS security_assignments_shift ON public.employee_assignments(shift_id);
CREATE INDEX IF NOT EXISTS security_locations_org ON public.locations(organization_id);
CREATE INDEX IF NOT EXISTS security_locations_creator ON public.locations(created_by);
CREATE INDEX IF NOT EXISTS security_qr_location ON public.qr_codes(location_id);
CREATE INDEX IF NOT EXISTS security_qr_creator ON public.qr_codes(created_by);
CREATE INDEX IF NOT EXISTS security_vacation_balance_org ON public.vacation_balances(organization_id);
CREATE INDEX IF NOT EXISTS security_absences_reporter ON public.absences(reported_by);
CREATE INDEX IF NOT EXISTS security_absences_reviewer ON public.absences(reviewed_by);
CREATE INDEX IF NOT EXISTS security_documents_uploader ON public.employee_documents(uploaded_by);
CREATE INDEX IF NOT EXISTS security_stubs_uploader ON public.pay_stubs(uploaded_by);
CREATE INDEX IF NOT EXISTS security_templates_org ON public.evaluation_templates(organization_id);
CREATE INDEX IF NOT EXISTS security_templates_creator ON public.evaluation_templates(created_by);
CREATE INDEX IF NOT EXISTS security_evaluations_template ON public.performance_evaluations(template_id);
CREATE INDEX IF NOT EXISTS security_evaluations_evaluator ON public.performance_evaluations(evaluator_id);
CREATE INDEX IF NOT EXISTS security_vacation_reviewer ON public.vacation_requests(reviewed_by);
COMMENT ON TABLE public.security_rate_limits IS 'Service-only quota counters: RLS without authenticated policies is intentional.';
