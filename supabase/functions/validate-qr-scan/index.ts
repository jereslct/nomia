import {
  z,
  preflight,
  parseBody,
  authenticate,
  quota,
  response,
  failure,
  HttpError,
  signingKey,
} from "../_shared/security.ts";
import {
  evaluatePosterScanVerification,
  parseStaticPosterQr,
} from "../_shared/geofence.ts";
import {
  evaluateOfflineCaptureWindow,
  isDynamicQrValidAtCapture,
} from "../_shared/offlineSync.ts";

const schema = z
  .object({
    qr_code: z.string().min(1).max(300),
    force_reentry: z.boolean().default(false),
    request_id: z.string().uuid().optional(),
    desired_event: z.enum(["auto", "entrada", "pausa_inicio", "pausa_fin", "salida"]).default("auto"),
    captured_at: z.string().max(40).nullable().optional(),
    gps: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(50000),
      })
      .nullable()
      .optional(),
    selfie_path: z.string().max(300).nullable().optional(),
  })
  .strict();

async function callFlexibleAttendance(
  admin: ReturnType<typeof Object>,
  params: Record<string, unknown>,
) {
  const { data, error } = await (admin as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> }).rpc(
    "record_flexible_attendance",
    params,
  );
  // Graceful degradation if migration 0012 (_recorded_at) is not yet applied in cloud
  if (error && "_recorded_at" in params) {
    const withoutRecordedAt = { ...params };
    delete withoutRecordedAt._recorded_at;
    return (admin as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> }).rpc(
      "record_flexible_attendance",
      withoutRecordedAt,
    );
  }
  return { data, error };
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const { admin, user } = await authenticate(req);
    const body = await parseBody(req, schema);
    await quota(admin, user.id, "qr.scan");

    const requestId = body.request_id || crypto.randomUUID();
    const offlineWin = evaluateOfflineCaptureWindow(body.captured_at ?? null);
    if (!offlineWin.valid) {
      throw new HttpError(
        400,
        "Marca de tiempo offline inválida o vencida (>24h)",
        offlineWin.reason,
      );
    }

    // Branch B: Static printed QR poster + foreground GPS + optional selfie (non-blocking)
    const staticPoster = parseStaticPosterQr(body.qr_code);
    if (staticPoster) {
      const { data: loc, error: locErr } = await admin
        .from("locations")
        .select("id, organization_id, is_active, verification_mode, static_poster_token, latitude, longitude, geofence_radius_meters, require_selfie")
        .eq("id", staticPoster.locationId)
        .maybeSingle();

      if (locErr || !loc || !loc.is_active || !loc.static_poster_token) {
        throw new HttpError(400, "Cartel QR no válido o sucursal inactiva", "QR_NOT_FOUND");
      }

      if (loc.verification_mode === "dynamic_qr") {
        throw new HttpError(400, "Esta sucursal solo admite QR dinámico rotativo", "MODE_MISMATCH");
      }

      if (loc.static_poster_token !== staticPoster.token) {
        throw new HttpError(400, "Cartel QR no auténtico", "INVALID_SIGNATURE");
      }

      const evaluation = evaluatePosterScanVerification({
        branchLat: loc.latitude ?? null,
        branchLng: loc.longitude ?? null,
        radiusMeters: loc.geofence_radius_meters ?? 100,
        requireSelfie: loc.require_selfie ?? true,
        gps: body.gps ?? null,
        selfiePath: body.selfie_path ?? null,
      });

      const finalStatus =
        offlineWin.isDelayed && evaluation.status === "verified"
          ? "flagged"
          : evaluation.status;
      const finalFlagReason =
        offlineWin.isDelayed && evaluation.status === "verified"
          ? "offline_delayed_sync"
          : evaluation.flagReason;

      const { data, error: recordError } = await callFlexibleAttendance(admin, {
        _user: user.id,
        _location: loc.id,
        _request: requestId,
        _qr: null,
        _desired_event: body.desired_event,
        _force: body.force_reentry,
        _verification_method: "static_qr_gps_selfie",
        _verification_status: finalStatus,
        _flag_reason: finalFlagReason,
        _gps_lat: body.gps?.lat ?? null,
        _gps_lng: body.gps?.lng ?? null,
        _gps_accuracy_m: body.gps?.accuracy ?? null,
        _distance_meters: evaluation.distanceMeters,
        _selfie_path: body.selfie_path ?? null,
        _recorded_at: offlineWin.recordedAtIso,
      });

      if (recordError) {
        throw new HttpError(403, "No se pudo registrar en esta ubicación", "USER_NOT_IN_ORG");
      }
      return response(req, data);
    }

    // Branch A: Existing dynamic HMAC-SHA256 rotating QR (100% preserved + offline cryptographic replay)
    if (!body.qr_code.startsWith("nomia:")) {
      throw new HttpError(400, "Código QR inválido", "INVALID_FORMAT");
    }

    const parts = body.qr_code.slice(6).split("|");
    if (
      parts.length !== 4 ||
      !z.string().uuid().safeParse(parts[0]).success ||
      !z.string().uuid().safeParse(parts[1]).success ||
      !/^\d{13}$/.test(parts[2]) ||
      !/^[A-Za-z0-9_-]{43}$/.test(parts[3])
    ) {
      throw new HttpError(400, "Estructura QR inválida", "INVALID_STRUCTURE");
    }

    // Always verify HMAC-SHA256 signature FIRST before checking expiry
    const sig = Uint8Array.from(
      atob(parts[3].replace(/-/g, "+").replace(/_/g, "/") + "="),
      (c) => c.charCodeAt(0),
    );
    const verified = await crypto.subtle.verify(
      "HMAC",
      await signingKey(),
      sig,
      new TextEncoder().encode(parts.slice(0, 3).join("|")),
    );
    if (!verified) {
      throw new HttpError(400, "Código QR no auténtico", "INVALID_SIGNATURE");
    }

    const expiry = Number(parts[2]);
    const qrWindow = isDynamicQrValidAtCapture(expiry, offlineWin.capturedMs);
    if (!qrWindow.ok) {
      throw new HttpError(400, "Código QR expirado", "QR_EXPIRED");
    }

    let qrQuery = admin
      .from("qr_codes")
      .select("id, location_id, created_by")
      .eq("code", body.qr_code);

    if (!qrWindow.usedOfflineWindow) {
      qrQuery = qrQuery.gt("expires_at", new Date().toISOString());
    }

    const { data: qr, error } = await qrQuery.maybeSingle();

    if (error || !qr || qr.location_id !== parts[1]) {
      throw new HttpError(400, "Código QR no válido", "QR_NOT_FOUND");
    }

    // A QR proves presence only when someone else displayed it
    if (qr.created_by === user.id) {
      throw new HttpError(
        403,
        "No podés fichar con un QR generado desde tu propia cuenta.",
        "SELF_GENERATED_QR",
      );
    }

    // Offline delayed dynamic QR scan: preserve original capture timestamp and flag for manager review
    if (qrWindow.usedOfflineWindow) {
      const { data: flexData, error: flexErr } = await callFlexibleAttendance(admin, {
        _user: user.id,
        _location: qr.location_id,
        _request: requestId,
        _qr: qr.id,
        _desired_event: body.desired_event,
        _force: body.force_reentry,
        _verification_method: "dynamic_qr",
        _verification_status: "flagged",
        _flag_reason: "offline_delayed_sync",
        _recorded_at: offlineWin.recordedAtIso,
      });
      if (flexErr) {
        throw new HttpError(403, "No se pudo registrar en esta ubicación", "USER_NOT_IN_ORG");
      }
      return response(req, flexData);
    }

    // Use record_flexible_attendance when an explicit pause event is requested; fallback to record_verified_attendance
    if (body.desired_event !== "auto" || offlineWin.isDelayed) {
      const { data: flexData, error: flexErr } = await callFlexibleAttendance(admin, {
        _user: user.id,
        _location: qr.location_id,
        _request: requestId,
        _qr: qr.id,
        _desired_event: body.desired_event,
        _force: body.force_reentry,
        _verification_method: "dynamic_qr",
        _verification_status: offlineWin.isDelayed ? "flagged" : "verified",
        _flag_reason: offlineWin.isDelayed ? "offline_delayed_sync" : null,
        _recorded_at: offlineWin.recordedAtIso,
      });
      if (!flexErr) return response(req, flexData);
    }

    const { data, error: recordError } = await admin.rpc("record_verified_attendance", {
      _user: user.id,
      _qr: qr.id,
      _request: requestId,
      _force: body.force_reentry,
    });
    if (recordError) {
      throw new HttpError(403, "No se pudo registrar en esta ubicación", "USER_NOT_IN_ORG");
    }
    return response(req, data);
  } catch (e) {
    return failure(req, e);
  }
});
