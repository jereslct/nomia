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
  IF TG_TABLE_NAME='employee_documents' AND TG_OP='INSERT' THEN
   IF NEW.uploaded_by<>auth.uid() OR (NOT admin_ok AND NEW.status<>'pending') THEN RAISE EXCEPTION 'Autor y revisión protegidos' USING ERRCODE='42501'; END IF;
  END IF;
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
