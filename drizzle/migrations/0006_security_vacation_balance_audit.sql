ALTER TABLE public.security_audit_events ADD COLUMN details jsonb;
CREATE OR REPLACE FUNCTION app_private.audit_balance_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 INSERT INTO public.security_audit_events(organization_id,actor_id,event,resource_id,details) VALUES(NEW.organization_id,auth.uid(),'vacation_balance.'||lower(TG_OP),NEW.id,jsonb_build_object('total_days',NEW.total_days,'used_days',NEW.used_days,'previous_total_days',CASE WHEN TG_OP='UPDATE' THEN OLD.total_days ELSE NULL END,'previous_used_days',CASE WHEN TG_OP='UPDATE' THEN OLD.used_days ELSE NULL END));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.audit_balance_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER audit_balance_change AFTER INSERT OR UPDATE ON public.vacation_balances FOR EACH ROW EXECUTE FUNCTION app_private.audit_balance_change();
