-- Additive migration (Fase 0 - B1): Organization timezone (default Argentina)
-- and overnight-safe day boundary in record_verified_attendance.
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/Argentina/Buenos_Aires';

CREATE OR REPLACE FUNCTION public.record_verified_attendance(
  _user uuid,
  _qr uuid,
  _request uuid,
  _force boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  q record;
  prev record;
  recent record;
  typ text;
  entries integer;
  exits integer;
  rid uuid;
  ts timestamptz;
  tz text;
  day_start timestamptz;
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
      'replayed', true
    );
  END IF;

  SELECT
    c.*,
    l.organization_id,
    l.is_active,
    coalesce(o.timezone, 'America/Argentina/Buenos_Aires') AS org_timezone
  INTO q
  FROM public.qr_codes c
  JOIN public.locations l ON l.id = c.location_id
  LEFT JOIN public.organizations o ON o.id = l.organization_id
  WHERE c.id = _qr AND c.expires_at > now();

  IF NOT FOUND
     OR NOT q.is_active
     OR q.organization_id IS NULL
     OR NOT app_private.org_contains_user(q.organization_id, _user) THEN
    RAISE EXCEPTION 'QR o pertenencia inválidos' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO prev
  FROM public.attendance_records
  WHERE user_id = _user
  ORDER BY recorded_at DESC, id DESC
  LIMIT 1;

  IF FOUND AND prev.qr_code_id = _qr AND prev.recorded_at > now() - interval '3 seconds' THEN
    RETURN jsonb_build_object(
      'success', true,
      'record_type', prev.record_type,
      'recorded_at', prev.recorded_at,
      'replayed', true
    );
  END IF;

  tz := q.org_timezone;
  day_start := date_trunc('day', now() AT TIME ZONE tz) AT TIME ZONE tz;

  SELECT count(*) FILTER (WHERE record_type = 'entrada'),
         count(*) FILTER (WHERE record_type = 'salida')
  INTO entries, exits
  FROM public.attendance_records
  WHERE user_id = _user AND recorded_at >= day_start;

  SELECT * INTO recent
  FROM public.attendance_records
  WHERE user_id = _user AND recorded_at >= now() - interval '16 hours'
  ORDER BY recorded_at DESC, id DESC
  LIMIT 1;

  IF FOUND AND recent.record_type = 'entrada' THEN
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

  INSERT INTO public.attendance_records(user_id, location_id, qr_code_id, record_type, recorded_at, request_id)
  VALUES (_user, q.location_id, _qr, typ, now(), _request)
  RETURNING id, recorded_at INTO rid, ts;

  RETURN jsonb_build_object(
    'success', true,
    'record_type', typ,
    'recorded_at', ts,
    'entry_count', entries + CASE WHEN typ = 'entrada' THEN 1 ELSE 0 END,
    'exit_count', exits + CASE WHEN typ = 'salida' THEN 1 ELSE 0 END,
    'message', CASE
      WHEN typ = 'entrada' THEN 'Entrada registrada correctamente.'
      ELSE 'Salida registrada correctamente.'
    END
  );
END
$$;

REVOKE ALL ON FUNCTION public.record_verified_attendance(uuid, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_verified_attendance(uuid, uuid, uuid, boolean) TO service_role;
