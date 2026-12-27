-- Additive migration (Fase 1B): Antifraud modes per branch (dynamic QR vs static QR + GPS + selfie),
-- split-shift pauses, kiosk DNI/PIN support, immutable attendance corrections log and privacy consents.

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS verification_mode text NOT NULL DEFAULT 'dynamic_qr',
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS geofence_radius_meters integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS static_poster_token text,
  ADD COLUMN IF NOT EXISTS require_selfie boolean NOT NULL DEFAULT true;

ALTER TABLE public.employee_assignments
  ADD COLUMN IF NOT EXISTS dni text,
  ADD COLUMN IF NOT EXISTS kiosk_pin text;

ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'verified',
  ADD COLUMN IF NOT EXISTS verification_method text NOT NULL DEFAULT 'dynamic_qr',
  ADD COLUMN IF NOT EXISTS flag_reason text,
  ADD COLUMN IF NOT EXISTS gps_lat double precision,
  ADD COLUMN IF NOT EXISTS gps_lng double precision,
  ADD COLUMN IF NOT EXISTS gps_accuracy_m double precision,
  ADD COLUMN IF NOT EXISTS distance_meters double precision,
  ADD COLUMN IF NOT EXISTS selfie_path text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

-- Allow managers/admins to review (approve/reject) flagged attendance records within their org
DROP POLICY IF EXISTS attendance_admin_review ON public.attendance_records;
CREATE POLICY attendance_admin_review
  ON public.attendance_records
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.locations l
      WHERE l.id = location_id AND app_private.is_org_admin(l.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.locations l
      WHERE l.id = location_id AND app_private.is_org_admin(l.organization_id)
    )
  );

-- Immutable append-only audit log for manual corrections & alert approvals
CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  attendance_record_id uuid REFERENCES public.attendance_records(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('approve_flagged', 'reject_flagged', 'close_forgotten_exit', 'manual_insert', 'edit_record')),
  previous_value jsonb,
  new_value jsonb,
  reason text NOT NULL,
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.attendance_corrections TO authenticated;
GRANT ALL ON public.attendance_corrections TO service_role;
REVOKE UPDATE, DELETE ON public.attendance_corrections FROM authenticated, anon;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS corrections_admin_read ON public.attendance_corrections;
CREATE POLICY corrections_admin_read
  ON public.attendance_corrections
  FOR SELECT TO authenticated
  USING (app_private.is_org_admin(organization_id));

DROP POLICY IF EXISTS corrections_admin_insert ON public.attendance_corrections;
CREATE POLICY corrections_admin_insert
  ON public.attendance_corrections
  FOR INSERT TO authenticated
  WITH CHECK (app_private.is_org_admin(organization_id) AND actor_id = auth.uid());

-- Informed consent log (Ley 25.326 Argentina)
CREATE TABLE IF NOT EXISTS public.privacy_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  policy_version text NOT NULL DEFAULT '2026-12-v1',
  accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, organization_id, policy_version)
);

GRANT SELECT, INSERT ON public.privacy_consents TO authenticated;
GRANT ALL ON public.privacy_consents TO service_role;
ALTER TABLE public.privacy_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS privacy_consents_own ON public.privacy_consents;
CREATE POLICY privacy_consents_own
  ON public.privacy_consents
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR app_private.is_org_admin(organization_id));

DROP POLICY IF EXISTS privacy_consents_insert_own ON public.privacy_consents;
CREATE POLICY privacy_consents_insert_own
  ON public.privacy_consents
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND app_private.org_contains_user(organization_id, auth.uid()));

-- Flexible atomic attendance recorder supporting dynamic QR, static QR + GPS/selfie, kiosk and pauses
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
  _selfie_path text DEFAULT NULL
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

  SELECT * INTO prev
  FROM public.attendance_records
  WHERE user_id = _user
  ORDER BY recorded_at DESC, id DESC
  LIMIT 1;

  IF FOUND AND prev.location_id = _location AND prev.recorded_at > now() - interval '3 seconds' THEN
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
    now(),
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
  uuid, uuid, uuid, uuid, text, boolean, text, text, text, double precision, double precision, double precision, double precision, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_flexible_attendance(
  uuid, uuid, uuid, uuid, text, boolean, text, text, text, double precision, double precision, double precision, double precision, text
) TO service_role;
