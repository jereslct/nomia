-- Additive migration (Fase 2): Push tokens for APNs/FCM, neutral B2B org access status RPC,
-- offline captured timestamp support in record_flexible_attendance, and account deletion quota.

CREATE TABLE IF NOT EXISTS public.device_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  device_name text,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, expo_push_token)
);

CREATE INDEX IF NOT EXISTS device_push_tokens_org_active_idx
  ON public.device_push_tokens (organization_id, is_active);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO authenticated;
GRANT ALL ON public.device_push_tokens TO service_role;
ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS device_push_tokens_own ON public.device_push_tokens;
CREATE POLICY device_push_tokens_own
  ON public.device_push_tokens
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Neutral B2B access status RPC (Apple 3.1.3(c) & employee privacy):
-- Returns ONLY { is_active: boolean }, never prices, plan codes or billing details.
CREATE OR REPLACE FUNCTION public.get_organization_access_status(_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sub record;
  allowed boolean := true;
BEGIN
  IF auth.uid() IS NULL OR NOT app_private.org_contains_user(_org_id, auth.uid()) THEN
    RAISE EXCEPTION 'Organización no autorizada' USING ERRCODE = '42501';
  END IF;

  SELECT status, trial_ends_at, grace_until
  INTO sub
  FROM public.organization_subscriptions
  WHERE organization_id = _org_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('is_active', true);
  END IF;

  IF sub.status = 'active' THEN
    allowed := true;
  ELSIF sub.status = 'trialing' AND (
    sub.trial_ends_at IS NULL
    OR sub.trial_ends_at >= now()
    OR (sub.grace_until IS NOT NULL AND sub.grace_until >= now())
  ) THEN
    allowed := true;
  ELSIF sub.status = 'past_due' AND (
    sub.grace_until IS NULL OR sub.grace_until >= now()
  ) THEN
    allowed := true;
  ELSE
    allowed := false;
  END IF;

  RETURN jsonb_build_object('is_active', allowed);
END
$$;

REVOKE ALL ON FUNCTION public.get_organization_access_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_organization_access_status(uuid) TO authenticated, service_role;

-- Extend consume_security_quota preserving every existing quota action from 0009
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
    WHEN 'account.delete' THEN cap := 3; secs := 3600;
    WHEN 'push.register' THEN cap := 20; secs := 3600;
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

-- Replace 14-arg overload cleanly to avoid PostgREST ambiguous overload resolution
DROP FUNCTION IF EXISTS public.record_flexible_attendance(
  uuid, uuid, uuid, uuid, text, boolean, text, text, text, double precision, double precision, double precision, double precision, text
);

CREATE OR REPLACE FUNCTION public.record_flexible_attendance(
  _user uuid,
  _location uuid,
  _request uuid,
  _qr uuid DEFAULT NULL,
  _desired_event text DEFAULT 'auto',
  _force boolean DEFAULT false,
  _verification_method text DEFAULT 'dynamic_qr',
  _verification_status text DEFAULT 'verified',
  _flag_reason text DEFAULT NULL,
  _gps_lat double precision DEFAULT NULL,
  _gps_lng double precision DEFAULT NULL,
  _gps_accuracy_m double precision DEFAULT NULL,
  _distance_meters double precision DEFAULT NULL,
  _selfie_path text DEFAULT NULL,
  _recorded_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  loc record;
  prev record;
  recent record;
  typ text;
  entries integer;
  exits integer;
  rid uuid;
  ts timestamptz;
  tz text;
  day_start timestamptz;
  effective_ts timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(_user::text, 1));

  SELECT * INTO prev
  FROM public.attendance_records
  WHERE user_id = _user AND request_id = _request;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'record_type', prev.record_type,
      'recorded_at', prev.recorded_at,
      'verification_status', prev.verification_status,
      'flag_reason', prev.flag_reason,
      'replayed', true
    );
  END IF;

  SELECT l.id, l.organization_id, l.is_active, coalesce(o.timezone, 'America/Argentina/Buenos_Aires') AS org_timezone
  INTO loc
  FROM public.locations l
  LEFT JOIN public.organizations o ON o.id = l.organization_id
  WHERE l.id = _location;

  IF NOT FOUND
     OR NOT loc.is_active
     OR loc.organization_id IS NULL
     OR NOT app_private.org_contains_user(loc.organization_id, _user) THEN
    RAISE EXCEPTION 'Ubicación o pertenencia inválidos' USING ERRCODE = '42501';
  END IF;

  effective_ts := CASE
    WHEN _recorded_at IS NOT NULL
      AND _recorded_at <= now() + interval '1 minute'
      AND _recorded_at >= now() - interval '24 hours'
    THEN _recorded_at
    ELSE now()
  END;

  SELECT * INTO prev
  FROM public.attendance_records
  WHERE user_id = _user
  ORDER BY recorded_at DESC, id DESC
  LIMIT 1;

  IF FOUND
     AND prev.location_id = _location
     AND abs(extract(epoch FROM (effective_ts - prev.recorded_at))) < 3 THEN
    RETURN jsonb_build_object(
      'success', true,
      'record_type', prev.record_type,
      'recorded_at', prev.recorded_at,
      'verification_status', prev.verification_status,
      'flag_reason', prev.flag_reason,
      'replayed', true
    );
  END IF;

  tz := loc.org_timezone;
  day_start := date_trunc('day', effective_ts AT TIME ZONE tz) AT TIME ZONE tz;

  SELECT count(*) FILTER (WHERE record_type = 'entrada'),
         count(*) FILTER (WHERE record_type = 'salida')
  INTO entries, exits
  FROM public.attendance_records
  WHERE user_id = _user AND recorded_at >= day_start AND recorded_at <= effective_ts;

  SELECT * INTO recent
  FROM public.attendance_records
  WHERE user_id = _user
    AND recorded_at >= effective_ts - interval '16 hours'
    AND recorded_at <= effective_ts
  ORDER BY recorded_at DESC, id DESC
  LIMIT 1;

  IF _desired_event IN ('entrada', 'pausa_inicio', 'pausa_fin', 'salida') THEN
    typ := _desired_event;
  ELSIF FOUND AND recent.record_type = 'pausa_inicio' THEN
    typ := 'pausa_fin';
  ELSIF FOUND AND recent.record_type IN ('entrada', 'pausa_fin') THEN
    typ := 'salida';
  ELSE
    typ := 'entrada';
    IF entries > 0 AND exits > 0 AND NOT _force THEN
      RETURN jsonb_build_object(
        'code', 'REENTRY_CONFIRMATION_NEEDED',
        'error', 'Ya completaste un ciclo de entrada/salida hoy.',
        'entry_count', entries,
        'exit_count', exits
      );
    END IF;
  END IF;

  INSERT INTO public.attendance_records(
    user_id,
    location_id,
    qr_code_id,
    record_type,
    recorded_at,
    request_id,
    verification_status,
    verification_method,
    flag_reason,
    gps_lat,
    gps_lng,
    gps_accuracy_m,
    distance_meters,
    selfie_path
  )
  VALUES (
    _user,
    _location,
    _qr,
    typ,
    effective_ts,
    _request,
    _verification_status,
    _verification_method,
    _flag_reason,
    _gps_lat,
    _gps_lng,
    _gps_accuracy_m,
    _distance_meters,
    _selfie_path
  )
  RETURNING id, recorded_at INTO rid, ts;

  RETURN jsonb_build_object(
    'success', true,
    'record_id', rid,
    'record_type', typ,
    'recorded_at', ts,
    'verification_status', _verification_status,
    'flag_reason', _flag_reason,
    'entry_count', entries + CASE WHEN typ = 'entrada' THEN 1 ELSE 0 END,
    'exit_count', exits + CASE WHEN typ = 'salida' THEN 1 ELSE 0 END,
    'message', CASE
      WHEN typ = 'entrada' AND _verification_status = 'flagged' THEN 'Entrada registrada con alerta para visado del encargado.'
      WHEN typ = 'salida' AND _verification_status = 'flagged' THEN 'Salida registrada con alerta para visado del encargado.'
      WHEN typ = 'pausa_inicio' THEN 'Inicio de pausa registrado.'
      WHEN typ = 'pausa_fin' THEN 'Fin de pausa registrado.'
      WHEN typ = 'entrada' THEN 'Entrada registrada correctamente.'
      ELSE 'Salida registrada correctamente.'
    END
  );
END
$$;

REVOKE ALL ON FUNCTION public.record_flexible_attendance(
  uuid, uuid, uuid, uuid, text, boolean, text, text, text, double precision, double precision, double precision, double precision, text, timestamptz
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_flexible_attendance(
  uuid, uuid, uuid, uuid, text, boolean, text, text, text, double precision, double precision, double precision, double precision, text, timestamptz
) TO service_role;
