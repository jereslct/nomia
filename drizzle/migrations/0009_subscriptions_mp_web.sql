-- Additive migration (Fase 1A): Web-only SaaS subscriptions (Mercado Pago),
-- idempotent webhook log and consumer cancellation requests (Botón de Baja).
-- Employees have NO SELECT access to billing tables.

CREATE TABLE IF NOT EXISTS public.organization_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_code text NOT NULL DEFAULT 'inicial' CHECK (plan_code IN ('inicial', 'pyme', 'cadena', 'mayorista')),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  employee_limit integer NOT NULL DEFAULT 10,
  price_ars integer NOT NULL DEFAULT 24900,
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'cancelled', 'paused')),
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  current_period_end timestamptz,
  grace_until timestamptz,
  mp_preapproval_id text,
  mp_payer_email text,
  cancelled_at timestamptz,
  cancellation_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.organization_subscriptions TO authenticated;
GRANT ALL ON public.organization_subscriptions TO service_role;
ALTER TABLE public.organization_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscriptions_admin_read ON public.organization_subscriptions;
CREATE POLICY subscriptions_admin_read
  ON public.organization_subscriptions
  FOR SELECT TO authenticated
  USING (app_private.is_org_admin(organization_id));

CREATE TABLE IF NOT EXISTS public.billing_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'mercadopago',
  event_id text NOT NULL,
  topic text NOT NULL,
  resource_id text,
  signature_valid boolean NOT NULL DEFAULT false,
  processed_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb,
  UNIQUE (provider, event_id)
);

GRANT ALL ON public.billing_webhook_events TO service_role;
REVOKE ALL ON public.billing_webhook_events FROM anon, authenticated;
ALTER TABLE public.billing_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.subscription_cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL,
  reason text,
  confirmation_code text NOT NULL,
  mp_cancelled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.subscription_cancellation_requests TO authenticated;
GRANT ALL ON public.subscription_cancellation_requests TO service_role;
ALTER TABLE public.subscription_cancellation_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cancellation_admin_read ON public.subscription_cancellation_requests;
CREATE POLICY cancellation_admin_read
  ON public.subscription_cancellation_requests
  FOR SELECT TO authenticated
  USING (app_private.is_org_admin(organization_id));

-- Extend consume_security_quota preserving every existing quota action
CREATE OR REPLACE FUNCTION public.consume_security_quota(_actor uuid, _action text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cap integer;
  secs integer;
  used integer;
  k text;
BEGIN
  CASE _action
    WHEN 'qr.generate' THEN cap := 10; secs := 60;
    WHEN 'qr.scan' THEN cap := 15; secs := 60;
    WHEN 'employee.create' THEN cap := 20; secs := 3600;
    WHEN 'invitation.send' THEN cap := 50; secs := 3600;
    WHEN 'file.upload' THEN cap := 30; secs := 3600;
    WHEN 'subscription.manage' THEN cap := 10; secs := 3600;
    WHEN 'kiosk.clock' THEN cap := 60; secs := 60;
    ELSE RAISE EXCEPTION 'Operación inválida';
  END CASE;

  k := _actor::text || ':' || _action || ':' || floor(extract(epoch FROM now()) / secs)::text;
  INSERT INTO public.security_rate_limits(key, attempts, expires_at)
  VALUES (k, 1, now() + make_interval(secs => secs * 2))
  ON CONFLICT (key) DO UPDATE SET attempts = security_rate_limits.attempts + 1
  RETURNING attempts INTO used;

  DELETE FROM public.security_rate_limits WHERE expires_at < now();
  RETURN used <= cap;
END
$$;

REVOKE ALL ON FUNCTION public.consume_security_quota(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_security_quota(uuid, text) TO service_role;
