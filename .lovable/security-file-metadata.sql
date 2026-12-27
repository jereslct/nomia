CREATE OR REPLACE FUNCTION app_private.guard_file_metadata() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bucket text; path text; obj record; org uuid; target uuid;
BEGIN
 IF auth.role()='service_role' THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='absences' THEN bucket:='absence-certificates'; path:=NEW.certificate_url; ELSE bucket:=CASE WHEN TG_TABLE_NAME='pay_stubs' THEN 'pay-stubs' ELSE 'employee-documents' END;path:=NEW.file_url; END IF;
 IF path IS NULL OR path='' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='absences' THEN IF NEW.certificate_url IS NOT DISTINCT FROM OLD.certificate_url THEN RETURN NEW; END IF;
  ELSE IF NEW.file_url IS NOT DISTINCT FROM OLD.file_url THEN RETURN NEW; END IF; END IF;
 END IF;
 IF position(NEW.organization_id::text||'/'||NEW.user_id::text||'/' IN path)<>1 OR path LIKE '%..%' THEN RAISE EXCEPTION 'Ruta del archivo inválida' USING ERRCODE='42501'; END IF;
 SELECT * INTO obj FROM storage.objects WHERE bucket_id=bucket AND name=path;
 IF NOT FOUND THEN RAISE EXCEPTION 'Archivo no encontrado' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME<>'absences' THEN NEW.file_size:=(obj.metadata->>'size')::bigint; IF NEW.file_size IS NULL OR NEW.file_size<1 OR NEW.file_size>10485760 THEN RAISE EXCEPTION 'Tamaño del archivo inválido'; END IF; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_file_metadata() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_file_metadata BEFORE INSERT OR UPDATE ON public.employee_documents FOR EACH ROW EXECUTE FUNCTION app_private.guard_file_metadata();
CREATE TRIGGER guard_file_metadata BEFORE INSERT OR UPDATE ON public.pay_stubs FOR EACH ROW EXECUTE FUNCTION app_private.guard_file_metadata();
CREATE TRIGGER guard_file_metadata BEFORE INSERT OR UPDATE ON public.absences FOR EACH ROW EXECUTE FUNCTION app_private.guard_file_metadata();
CREATE OR REPLACE FUNCTION app_private.guard_profile_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF length(NEW.full_name)>120 OR length(NEW.email)>254 OR length(coalesce(NEW.phone_number,''))>40 OR length(coalesce(NEW.avatar_url,''))>600000 THEN RAISE EXCEPTION 'Datos del perfil demasiado largos'; END IF;
 IF TG_OP='UPDATE' AND auth.role()<>'service_role' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.email IS DISTINCT FROM OLD.email OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN RAISE EXCEPTION 'Identidad del perfil protegida' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_profile_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_profile_fields BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION app_private.guard_profile_fields();
CREATE OR REPLACE FUNCTION app_private.guard_request_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF length(coalesce(NEW.reason,''))>2000 OR length(coalesce(NEW.review_notes,''))>2000 THEN RAISE EXCEPTION 'Texto demasiado largo'; END IF;
 IF TG_OP='UPDATE' AND (NEW.start_date IS DISTINCT FROM OLD.start_date OR NEW.end_date IS DISTINCT FROM OLD.end_date OR NEW.days_count IS DISTINCT FROM OLD.days_count) THEN RAISE EXCEPTION 'Fechas y días protegidos'; END IF;
 IF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved','rejected') AND auth.role()<>'service_role' THEN NEW.reviewed_by:=auth.uid();NEW.reviewed_at:=now(); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_request_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_request_fields BEFORE INSERT OR UPDATE ON public.vacation_requests FOR EACH ROW EXECUTE FUNCTION app_private.guard_request_fields();
ALTER TABLE public.vacation_balances ADD CONSTRAINT valid_vacation_balance CHECK(total_days>=0 AND used_days>=0 AND used_days<=total_days) NOT VALID;
