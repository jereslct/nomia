CREATE OR REPLACE FUNCTION app_private.user_is_org_admin(_org_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT _user_id IS NOT NULL AND (EXISTS(SELECT 1 FROM public.organizations WHERE id=_org_id AND owner_id=_user_id) OR (app_private.has_role(_user_id,'admin') AND EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=_org_id AND user_id=_user_id AND status='accepted')))
$$;
REVOKE ALL ON FUNCTION app_private.user_is_org_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    NEW.email
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');

  -- Auto-accept pending invitations for this email only while the inviter still administers the organization
  UPDATE public.organization_members m
  SET
    user_id = NEW.id,
    status = 'accepted',
    accepted_at = now()
  WHERE
    m.invited_email = NEW.email
    AND m.status = 'pending'
    AND app_private.user_is_org_admin(m.organization_id, m.invited_by);

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION app_private.guard_hr_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE org uuid; target uuid; admin_ok boolean; working integer; me uuid;
BEGIN
 org:=NEW.organization_id; target:=NEW.user_id; me:=auth.uid();
 admin_ok:=app_private.is_org_admin(org);
 IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN RAISE EXCEPTION 'Identidad del recurso protegida' USING ERRCODE='42501'; END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' THEN
  IF NOT app_private.org_contains_user(org,target) THEN RAISE EXCEPTION 'Empleado fuera de la organización' USING ERRCODE='42501'; END IF;

  IF TG_TABLE_NAME='absences' THEN
   IF TG_OP='INSERT' THEN
    IF admin_ok THEN NEW.reported_by:=me; END IF;
    IF NEW.status<>'pending' THEN
     IF target IS NOT DISTINCT FROM me THEN RAISE EXCEPTION 'No podés revisar tu propia falta' USING ERRCODE='42501'; END IF;
     NEW.reviewed_by:=me; NEW.reviewed_at:=now();
    ELSE
     NEW.reviewed_by:=NULL; NEW.reviewed_at:=NULL;
    END IF;
   ELSIF NOT admin_ok THEN
    IF (to_jsonb(NEW)-ARRAY['justification','certificate_url','certificate_file_name','status']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['justification','certificate_url','certificate_file_name','status']) OR NEW.status<>'pending' THEN RAISE EXCEPTION 'Solo podés enviar una justificación' USING ERRCODE='42501'; END IF;
   ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status='pending' THEN
     IF target IS DISTINCT FROM me THEN RAISE EXCEPTION 'Una decisión ya tomada no se puede revertir' USING ERRCODE='42501'; END IF;
     NEW.reviewed_by:=OLD.reviewed_by; NEW.reviewed_at:=OLD.reviewed_at;
    ELSE
     IF OLD.status<>'pending' THEN RAISE EXCEPTION 'Una decisión ya tomada no se puede revertir' USING ERRCODE='42501'; END IF;
     IF target IS NOT DISTINCT FROM me THEN RAISE EXCEPTION 'No podés revisar tu propia falta' USING ERRCODE='42501'; END IF;
     NEW.reviewed_by:=me; NEW.reviewed_at:=now();
    END IF;
   ELSE
    NEW.reviewed_by:=OLD.reviewed_by; NEW.reviewed_at:=OLD.reviewed_at;
   END IF;
  END IF;

  IF TG_TABLE_NAME='pay_stubs' AND NOT admin_ok THEN
   IF TG_OP<>'UPDATE' OR (to_jsonb(NEW)-'downloaded_at') IS DISTINCT FROM (to_jsonb(OLD)-'downloaded_at') THEN RAISE EXCEPTION 'Recibo protegido' USING ERRCODE='42501'; END IF;
   NEW.downloaded_at:=now();
  END IF;

  IF TG_TABLE_NAME='vacation_requests' THEN
   IF TG_OP='INSERT' THEN
    IF NEW.status<>'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.review_notes IS NOT NULL THEN RAISE EXCEPTION 'Revisión protegida' USING ERRCODE='42501'; END IF;
   ELSIF NOT admin_ok THEN
    IF OLD.status<>'pending' OR NEW.status NOT IN ('pending','cancelled') OR (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN RAISE EXCEPTION 'Solo podés cancelar solicitudes pendientes' USING ERRCODE='42501'; END IF;
   ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status<>'pending' THEN RAISE EXCEPTION 'La solicitud ya fue resuelta y no se puede cambiar' USING ERRCODE='42501'; END IF;
    IF NEW.status='cancelled' THEN
     IF target IS DISTINCT FROM me THEN RAISE EXCEPTION 'Solo quien pidió las vacaciones puede cancelarlas' USING ERRCODE='42501'; END IF;
     NEW.reviewed_by:=OLD.reviewed_by; NEW.reviewed_at:=OLD.reviewed_at; NEW.review_notes:=OLD.review_notes;
    ELSE
     NEW.reviewed_by:=me; NEW.reviewed_at:=now();
    END IF;
   ELSE
    NEW.reviewed_by:=OLD.reviewed_by; NEW.reviewed_at:=OLD.reviewed_at; NEW.review_notes:=OLD.review_notes;
   END IF;
  END IF;

  IF TG_TABLE_NAME='employee_documents' THEN
   IF TG_OP='INSERT' THEN
    IF NEW.uploaded_by IS DISTINCT FROM me OR (NEW.status<>'pending' AND (NOT admin_ok OR target IS NOT DISTINCT FROM me)) THEN RAISE EXCEPTION 'Autor y revisión protegidos' USING ERRCODE='42501'; END IF;
   ELSE
    IF NEW.uploaded_by IS DISTINCT FROM OLD.uploaded_by THEN RAISE EXCEPTION 'Autor del documento protegido' USING ERRCODE='42501'; END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND target IS NOT DISTINCT FROM me THEN RAISE EXCEPTION 'No podés revisar tu propio documento' USING ERRCODE='42501'; END IF;
   END IF;
  END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_evaluation()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 IF auth.uid() IS NULL OR auth.role() IS NOT DISTINCT FROM 'service_role' THEN RETURN NEW; END IF;
 IF NEW.user_id = auth.uid() THEN RAISE EXCEPTION 'No podés evaluarte a vos mismo' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN
  NEW.evaluator_id:=auth.uid();
 ELSIF NEW.evaluator_id IS DISTINCT FROM OLD.evaluator_id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
  RAISE EXCEPTION 'Identidad de la evaluación protegida' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_evaluation ON public.performance_evaluations;
CREATE TRIGGER guard_evaluation BEFORE INSERT OR UPDATE ON public.performance_evaluations FOR EACH ROW EXECUTE FUNCTION app_private.guard_evaluation();

CREATE OR REPLACE FUNCTION app_private.guard_attendance_qr()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF NEW.qr_code_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.qr_codes WHERE id=NEW.qr_code_id AND created_by=NEW.user_id) THEN
  RAISE EXCEPTION 'El QR fue generado por la misma cuenta que intenta fichar' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_attendance_qr ON public.attendance_records;
CREATE TRIGGER guard_attendance_qr BEFORE INSERT ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION app_private.guard_attendance_qr();

ALTER POLICY secure_select ON public.absences USING (((user_id = (SELECT auth.uid())) AND app_private.org_contains_user(organization_id, (SELECT auth.uid()))) OR app_private.is_org_admin(organization_id));
ALTER POLICY secure_select ON public.employee_documents USING (((user_id = (SELECT auth.uid())) AND app_private.org_contains_user(organization_id, (SELECT auth.uid()))) OR app_private.is_org_admin(organization_id));
ALTER POLICY secure_select ON public.vacation_requests USING (((user_id = (SELECT auth.uid())) AND app_private.org_contains_user(organization_id, (SELECT auth.uid()))) OR app_private.is_org_admin(organization_id));