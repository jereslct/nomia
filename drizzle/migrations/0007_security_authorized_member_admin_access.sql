CREATE OR REPLACE FUNCTION app_private.guard_membership() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR auth.role()='service_role' THEN RETURN NEW; END IF;
 IF NOT app_private.is_org_admin(NEW.organization_id) THEN RAISE EXCEPTION 'Organización no autorizada' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.invited_email IS DISTINCT FROM OLD.invited_email OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.status IS DISTINCT FROM OLD.status OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at) THEN RAISE EXCEPTION 'Identidad y aceptación protegidas' USING ERRCODE='42501'; END IF;
 IF NEW.user_id IS NOT NULL AND NEW.user_id<>auth.uid() AND NOT app_private.users_share_organization(auth.uid(),NEW.user_id) THEN RAISE EXCEPTION 'Se requiere invitación por correo' USING ERRCODE='42501'; END IF;
 IF NEW.user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM auth.users WHERE id=NEW.user_id AND lower(email)=lower(NEW.invited_email)) THEN RAISE EXCEPTION 'Correo y usuario no coinciden' USING ERRCODE='42501'; END IF;
 IF NEW.user_id IS NULL AND NEW.status<>'pending' THEN RAISE EXCEPTION 'Invitación sin aceptar' USING ERRCODE='42501'; END IF;
 NEW.invited_by:=auth.uid();NEW.invited_email:=lower(NEW.invited_email);RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_membership() FROM PUBLIC,anon,authenticated;

DO $$ DECLARE p record; BEGIN FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='organization_members' LOOP EXECUTE format('DROP POLICY %I ON public.organization_members',p.policyname); END LOOP; END $$;
CREATE POLICY members_read ON public.organization_members FOR SELECT TO authenticated USING(user_id=(select auth.uid()) OR app_private.is_org_admin(organization_id) OR invited_email=app_private.get_user_email((select auth.uid())));
CREATE POLICY members_insert ON public.organization_members FOR INSERT TO authenticated WITH CHECK(app_private.is_org_admin(organization_id));
CREATE POLICY members_update ON public.organization_members FOR UPDATE TO authenticated USING(app_private.is_org_admin(organization_id)) WITH CHECK(app_private.is_org_admin(organization_id));
CREATE POLICY members_delete ON public.organization_members FOR DELETE TO authenticated USING(app_private.is_org_admin(organization_id));
