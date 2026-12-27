-- Additive hardening; preserves all existing rows.
CREATE OR REPLACE FUNCTION app_private.is_org_admin(_org_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (EXISTS(SELECT 1 FROM public.organizations WHERE id=_org_id AND owner_id=auth.uid()) OR (app_private.has_role(auth.uid(),'admin') AND EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=_org_id AND user_id=auth.uid() AND status='accepted')))
$$;
CREATE OR REPLACE FUNCTION app_private.org_contains_user(_org_id uuid,_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.organizations WHERE id=_org_id AND owner_id=_user_id) OR EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=_org_id AND user_id=_user_id AND status='accepted')
$$;
REVOKE ALL ON FUNCTION app_private.org_contains_user(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION app_private.org_contains_user(uuid,uuid) TO authenticated,service_role;

-- Replace every overlapping policy on sensitive resources, not just a SELECT policy.
DO $$ DECLARE p record; BEGIN
 FOR p IN SELECT tablename,policyname FROM pg_policies WHERE schemaname='public' AND tablename=ANY(ARRAY['user_roles','attendance_records','locations','qr_codes','absences','employee_documents','pay_stubs','vacation_requests','employee_assignments','vacation_balances','work_shifts','evaluation_templates','performance_evaluations','profiles']) LOOP
 EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,p.tablename);
 END LOOP;
END $$;
REVOKE INSERT,UPDATE,DELETE ON public.user_roles FROM authenticated,anon;
CREATE POLICY roles_read ON public.user_roles FOR SELECT TO authenticated USING(user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.organization_members m WHERE m.user_id=user_roles.user_id AND m.status='accepted' AND app_private.is_org_admin(m.organization_id)));
CREATE POLICY attendance_read ON public.attendance_records FOR SELECT TO authenticated USING(user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.locations l WHERE l.id=location_id AND app_private.is_org_admin(l.organization_id)));
CREATE POLICY attendance_admin_insert ON public.attendance_records FOR INSERT TO authenticated WITH CHECK(EXISTS(SELECT 1 FROM public.locations l WHERE l.id=location_id AND app_private.is_org_admin(l.organization_id) AND app_private.org_contains_user(l.organization_id,user_id)) AND qr_code_id IS NULL);
CREATE POLICY locations_read ON public.locations FOR SELECT TO authenticated USING(app_private.user_belongs_to_org(organization_id));
CREATE POLICY locations_insert ON public.locations FOR INSERT TO authenticated WITH CHECK(app_private.is_org_admin(organization_id) AND created_by=auth.uid());
CREATE POLICY locations_update ON public.locations FOR UPDATE TO authenticated USING(app_private.is_org_admin(organization_id)) WITH CHECK(app_private.is_org_admin(organization_id));
CREATE POLICY locations_delete ON public.locations FOR DELETE TO authenticated USING(app_private.is_org_admin(organization_id));
CREATE POLICY qr_read ON public.qr_codes FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.locations l WHERE l.id=location_id AND (app_private.is_org_admin(l.organization_id) OR (expires_at>now() AND l.is_active AND app_private.user_belongs_to_org(l.organization_id)))));
CREATE POLICY qr_delete ON public.qr_codes FOR DELETE TO authenticated USING(EXISTS(SELECT 1 FROM public.locations l WHERE l.id=location_id AND app_private.is_org_admin(l.organization_id)));
CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated USING(user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.organization_members m WHERE m.user_id=profiles.user_id AND m.status='accepted' AND app_private.is_org_admin(m.organization_id)));
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid());
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['absences','employee_documents','pay_stubs','vacation_requests','vacation_balances','employee_assignments','performance_evaluations'] LOOP
 EXECUTE format('CREATE POLICY scoped_read ON public.%I FOR SELECT TO authenticated USING(user_id=auth.uid() OR app_private.is_org_admin(organization_id))',t);
 EXECUTE format('CREATE POLICY scoped_admin_insert ON public.%I FOR INSERT TO authenticated WITH CHECK(app_private.is_org_admin(organization_id) AND app_private.org_contains_user(organization_id,user_id))',t);
 EXECUTE format('CREATE POLICY scoped_admin_update ON public.%I FOR UPDATE TO authenticated USING(app_private.is_org_admin(organization_id)) WITH CHECK(app_private.is_org_admin(organization_id) AND app_private.org_contains_user(organization_id,user_id))',t);
 END LOOP;
END $$;
CREATE POLICY absences_own_update ON public.absences FOR UPDATE TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid() AND app_private.org_contains_user(organization_id,auth.uid()));
CREATE POLICY documents_own_insert ON public.employee_documents FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND app_private.org_contains_user(organization_id,auth.uid()) AND uploaded_by=auth.uid() AND status='pending');
CREATE POLICY documents_delete ON public.employee_documents FOR DELETE TO authenticated USING(user_id=auth.uid() OR app_private.is_org_admin(organization_id));
CREATE POLICY paystubs_own_download ON public.pay_stubs FOR UPDATE TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
CREATE POLICY paystubs_delete ON public.pay_stubs FOR DELETE TO authenticated USING(app_private.is_org_admin(organization_id));
CREATE POLICY vacations_own_insert ON public.vacation_requests FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND app_private.org_contains_user(organization_id,auth.uid()) AND status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_notes IS NULL);
CREATE POLICY vacations_own_update ON public.vacation_requests FOR UPDATE TO authenticated USING(user_id=auth.uid() AND status='pending') WITH CHECK(user_id=auth.uid() AND status IN ('pending','cancelled') AND app_private.org_contains_user(organization_id,auth.uid()));
CREATE POLICY assignments_delete ON public.employee_assignments FOR DELETE TO authenticated USING(app_private.is_org_admin(organization_id));
CREATE POLICY shifts_read ON public.work_shifts FOR SELECT TO authenticated USING(app_private.user_belongs_to_org(organization_id));
CREATE POLICY shifts_admin ON public.work_shifts FOR ALL TO authenticated USING(app_private.is_org_admin(organization_id)) WITH CHECK(app_private.is_org_admin(organization_id));
CREATE POLICY templates_admin ON public.evaluation_templates FOR ALL TO authenticated USING(app_private.is_org_admin(organization_id)) WITH CHECK(app_private.is_org_admin(organization_id));

-- Protect sensitive properties even when a row is writable.
CREATE OR REPLACE FUNCTION app_private.guard_hr_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE org uuid; target uuid; admin_ok boolean; working integer;
BEGIN
 org:=NEW.organization_id; target:=NEW.user_id;
 admin_ok:=app_private.is_org_admin(org);
 IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN RAISE EXCEPTION 'Identidad del recurso protegida' USING ERRCODE='42501'; END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' THEN
  IF NOT app_private.org_contains_user(org,target) THEN RAISE EXCEPTION 'Empleado fuera de la organización' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME='absences' AND NOT admin_ok AND TG_OP='UPDATE' THEN
   IF (to_jsonb(NEW)-ARRAY['justification','certificate_url','certificate_file_name','status']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['justification','certificate_url','certificate_file_name','status']) OR NEW.status<>'pending' THEN RAISE EXCEPTION 'Solo podés enviar una justificación' USING ERRCODE='42501'; END IF;
  END IF;
  IF TG_TABLE_NAME='pay_stubs' AND NOT admin_ok THEN
   IF TG_OP<>'UPDATE' OR (to_jsonb(NEW)-'downloaded_at') IS DISTINCT FROM (to_jsonb(OLD)-'downloaded_at') THEN RAISE EXCEPTION 'Recibo protegido' USING ERRCODE='42501'; END IF;
   NEW.downloaded_at:=now();
  END IF;
  IF TG_TABLE_NAME='vacation_requests' AND NOT admin_ok THEN
   IF TG_OP='INSERT' AND (NEW.status<>'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.review_notes IS NOT NULL) THEN RAISE EXCEPTION 'Revisión protegida' USING ERRCODE='42501'; END IF;
   IF TG_OP='UPDATE' AND (OLD.status<>'pending' OR NEW.status NOT IN ('pending','cancelled') OR (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status')) THEN RAISE EXCEPTION 'Solo podés cancelar solicitudes pendientes' USING ERRCODE='42501'; END IF;
  END IF;
  IF TG_TABLE_NAME='employee_documents' AND TG_OP='INSERT' AND (NEW.uploaded_by<>auth.uid() OR (NOT admin_ok AND NEW.status<>'pending')) THEN RAISE EXCEPTION 'Autor y revisión protegidos' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME='absences' AND admin_ok AND TG_OP='INSERT' THEN NEW.reported_by:=auth.uid(); END IF;
 END IF;
 IF TG_TABLE_NAME='vacation_requests' AND TG_OP='INSERT' THEN
  IF NEW.end_date<NEW.start_date OR NEW.end_date-NEW.start_date>366 THEN RAISE EXCEPTION 'Rango de vacaciones inválido'; END IF;
  SELECT count(*) INTO working FROM generate_series(NEW.start_date::timestamp,NEW.end_date::timestamp,interval '1 day') d WHERE extract(isodow FROM d)<6;
  IF working<=0 OR NEW.days_count<>working THEN RAISE EXCEPTION 'Cantidad de días inválida'; END IF;
 END IF;
 IF TG_TABLE_NAME='employee_assignments' THEN
  IF NEW.location_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.locations WHERE id=NEW.location_id AND organization_id=org AND is_active) THEN RAISE EXCEPTION 'Sucursal inválida'; END IF;
  IF NEW.shift_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.work_shifts WHERE id=NEW.shift_id AND organization_id=org) THEN RAISE EXCEPTION 'Turno inválido'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_hr_write() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['absences','employee_documents','pay_stubs','vacation_requests','employee_assignments'] LOOP EXECUTE format('CREATE TRIGGER guard_hr_write BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION app_private.guard_hr_write()',t); END LOOP; END $$;

CREATE OR REPLACE FUNCTION app_private.guard_single_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.user_id AND id<>NEW.id) THEN RAISE EXCEPTION 'El usuario ya tiene un rol'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_single_role() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_single_role BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION app_private.guard_single_role();

CREATE TABLE public.security_audit_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,actor_id uuid,event text NOT NULL CHECK(length(event)<=80),resource_id uuid,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.security_audit_events TO authenticated; GRANT ALL ON public.security_audit_events TO service_role;
ALTER TABLE public.security_audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_org_read ON public.security_audit_events FOR SELECT TO authenticated USING(app_private.is_org_admin(organization_id));
CREATE INDEX security_audit_org_time ON public.security_audit_events(organization_id,created_at);
CREATE OR REPLACE FUNCTION app_private.audit_sensitive_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE org uuid; BEGIN
 IF TG_TABLE_NAME='attendance_records' THEN SELECT organization_id INTO org FROM public.locations WHERE id=NEW.location_id; ELSE org:=NEW.organization_id; END IF;
 INSERT INTO public.security_audit_events(organization_id,actor_id,event,resource_id) VALUES(org,auth.uid(),TG_TABLE_NAME||'.'||lower(TG_OP),NEW.id); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.audit_sensitive_change() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['attendance_records','absences','vacation_requests','employee_documents','pay_stubs','employee_assignments'] LOOP EXECUTE format('CREATE TRIGGER audit_sensitive_change AFTER INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION app_private.audit_sensitive_change()',t); END LOOP; END $$;

CREATE OR REPLACE FUNCTION app_private.apply_vacation_balance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE delta integer; yr integer; BEGIN
 delta:=CASE WHEN NEW.status='approved' THEN NEW.days_count ELSE 0 END-CASE WHEN OLD.status='approved' THEN OLD.days_count ELSE 0 END;
 IF delta<>0 THEN
  yr:=extract(year FROM NEW.start_date);
  UPDATE public.vacation_balances SET used_days=used_days+delta,updated_at=now() WHERE organization_id=NEW.organization_id AND user_id=NEW.user_id AND year=yr AND used_days+delta>=0 AND used_days+delta<=total_days;
  IF NOT FOUND THEN RAISE EXCEPTION 'Saldo de vacaciones insuficiente o no asignado'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.apply_vacation_balance() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER apply_vacation_balance AFTER UPDATE ON public.vacation_requests FOR EACH ROW EXECUTE FUNCTION app_private.apply_vacation_balance();

-- File access: validating upload endpoint owns INSERT; employees cannot edit salaries.
CREATE OR REPLACE FUNCTION app_private.hr_path_access(_name text,_admin_only boolean) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE parts text[]; org uuid; target uuid; BEGIN
 parts:=string_to_array(_name,'/');
 IF array_length(parts,1)<>3 OR parts[1]!~*'^[0-9a-f-]{36}$' OR parts[2]!~*'^[0-9a-f-]{36}$' THEN RETURN false; END IF;
 BEGIN org:=parts[1]::uuid; target:=parts[2]::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
 RETURN app_private.org_contains_user(org,target) AND (app_private.is_org_admin(org) OR (NOT _admin_only AND target=auth.uid()));
END $$;
REVOKE ALL ON FUNCTION app_private.hr_path_access(text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION app_private.hr_path_access(text,boolean) TO authenticated,service_role;
DROP POLICY IF EXISTS "HR files: owner or org admin can read" ON storage.objects;
DROP POLICY IF EXISTS "HR files: owner or org admin can upload" ON storage.objects;
DROP POLICY IF EXISTS "HR files: owner or org admin can update" ON storage.objects;
DROP POLICY IF EXISTS "HR files: owner or org admin can delete" ON storage.objects;
CREATE POLICY hr_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id IN ('absence-certificates','employee-documents','pay-stubs') AND app_private.hr_path_access(name,false));
CREATE POLICY hr_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id IN ('absence-certificates','employee-documents','pay-stubs') AND app_private.hr_path_access(name,bucket_id='pay-stubs'));

-- Shared quotas, service-only invocation; never callable directly by visitors.
CREATE TABLE public.security_rate_limits(key text PRIMARY KEY,attempts integer NOT NULL,expires_at timestamptz NOT NULL);
GRANT ALL ON public.security_rate_limits TO service_role; REVOKE ALL ON public.security_rate_limits FROM anon,authenticated;
ALTER TABLE public.security_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE INDEX security_rate_expiry ON public.security_rate_limits(expires_at);
CREATE OR REPLACE FUNCTION public.consume_security_quota(_actor uuid,_action text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE cap integer; secs integer; used integer; k text; BEGIN
 CASE _action WHEN 'qr.generate' THEN cap:=10; secs:=60; WHEN 'qr.scan' THEN cap:=15; secs:=60; WHEN 'employee.create' THEN cap:=20; secs:=3600; WHEN 'invitation.send' THEN cap:=50; secs:=3600; WHEN 'file.upload' THEN cap:=30; secs:=3600; ELSE RAISE EXCEPTION 'Operación inválida'; END CASE;
 k:=_actor::text||':'||_action||':'||floor(extract(epoch FROM now())/secs)::text;
 INSERT INTO public.security_rate_limits(key,attempts,expires_at) VALUES(k,1,now()+make_interval(secs=>secs*2)) ON CONFLICT(key) DO UPDATE SET attempts=security_rate_limits.attempts+1 RETURNING attempts INTO used;
 DELETE FROM public.security_rate_limits WHERE expires_at<now(); RETURN used<=cap;
END $$;
REVOKE ALL ON FUNCTION public.consume_security_quota(uuid,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.consume_security_quota(uuid,text) TO service_role;
ALTER TABLE public.attendance_records ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX attendance_request_key ON public.attendance_records(user_id,request_id) WHERE request_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.record_verified_attendance(_user uuid,_qr uuid,_request uuid,_force boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE q record; prev record; typ text; entries integer; exits integer; rid uuid; ts timestamptz; org uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(_user::text,1));
 SELECT * INTO prev FROM public.attendance_records WHERE user_id=_user AND request_id=_request;
 IF FOUND THEN RETURN jsonb_build_object('success',true,'record_type',prev.record_type,'recorded_at',prev.recorded_at,'replayed',true); END IF;
 SELECT c.*,l.organization_id,l.is_active INTO q FROM public.qr_codes c JOIN public.locations l ON l.id=c.location_id WHERE c.id=_qr AND c.expires_at>now();
 IF NOT FOUND OR NOT q.is_active OR q.organization_id IS NULL OR NOT app_private.org_contains_user(q.organization_id,_user) THEN RAISE EXCEPTION 'QR o pertenencia inválidos' USING ERRCODE='42501'; END IF;
 SELECT * INTO prev FROM public.attendance_records WHERE user_id=_user ORDER BY recorded_at DESC,id DESC LIMIT 1;
 IF FOUND AND prev.qr_code_id=_qr AND prev.recorded_at>now()-interval '3 seconds' THEN RETURN jsonb_build_object('success',true,'record_type',prev.record_type,'recorded_at',prev.recorded_at,'replayed',true); END IF;
 SELECT count(*) FILTER(WHERE record_type='entrada'),count(*) FILTER(WHERE record_type='salida') INTO entries,exits FROM public.attendance_records WHERE user_id=_user AND recorded_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 SELECT * INTO prev FROM public.attendance_records WHERE user_id=_user AND recorded_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' ORDER BY recorded_at DESC,id DESC LIMIT 1;
 typ:=CASE WHEN prev.id IS NULL OR prev.record_type='salida' THEN 'entrada' ELSE 'salida' END;
 IF typ='entrada' AND entries>0 AND exits>0 AND NOT _force THEN RETURN jsonb_build_object('code','REENTRY_CONFIRMATION_NEEDED','error','Ya completaste un ciclo de entrada/salida hoy.','entry_count',entries,'exit_count',exits); END IF;
 INSERT INTO public.attendance_records(user_id,location_id,qr_code_id,record_type,recorded_at,request_id) VALUES(_user,q.location_id,_qr,typ,now(),_request) RETURNING id,recorded_at INTO rid,ts;
 RETURN jsonb_build_object('success',true,'record_type',typ,'recorded_at',ts,'entry_count',entries+CASE WHEN typ='entrada' THEN 1 ELSE 0 END,'exit_count',exits+CASE WHEN typ='salida' THEN 1 ELSE 0 END,'message',CASE WHEN typ='entrada' THEN 'Entrada registrada correctamente.' ELSE 'Salida registrada correctamente.' END);
END $$;
REVOKE ALL ON FUNCTION public.record_verified_attendance(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.record_verified_attendance(uuid,uuid,uuid,boolean) TO service_role;
