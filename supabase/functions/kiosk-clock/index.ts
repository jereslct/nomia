import {
  z,
  preflight,
  parseBody,
  authenticate,
  requireAdmin,
  orgAccess,
  quota,
  response,
  failure,
  HttpError,
  audit,
} from "../_shared/security.ts";

const schema = z
  .object({
    location_id: z.string().uuid(),
    identifier: z.string().trim().min(4).max(64),
    desired_event: z.enum(["auto", "entrada", "pausa_inicio", "pausa_fin", "salida"]).default("auto"),
    selfie_path: z.string().max(300).nullable().optional(),
    request_id: z.string().uuid().optional(),
  })
  .strict();

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const { caller, admin, user } = await authenticate(req);
    await requireAdmin(caller, user.id);
    const body = await parseBody(req, schema);

    const { data: loc, error: locErr } = await admin
      .from("locations")
      .select("id, organization_id, is_active, require_selfie")
      .eq("id", body.location_id)
      .maybeSingle();

    if (locErr || !loc?.organization_id || !loc.is_active) {
      throw new HttpError(403, "Sucursal no autorizada");
    }

    await orgAccess(admin, loc.organization_id, user.id, true);
    await quota(admin, user.id, "kiosk.clock");

    const normalized = body.identifier.startsWith("nomia-emp:")
      ? body.identifier.slice("nomia-emp:".length)
      : body.identifier;

    const isUuid = z.string().uuid().safeParse(normalized).success;
    let targetUserId: string | null = null;

    if (isUuid) {
      const { data: member } = await admin
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", loc.organization_id)
        .eq("user_id", normalized)
        .eq("status", "accepted")
        .maybeSingle();
      targetUserId = member?.user_id ?? null;
    } else {
      const { data: byPin } = await admin
        .from("employee_assignments")
        .select("user_id")
        .eq("organization_id", loc.organization_id)
        .or(`dni.eq.${normalized},kiosk_pin.eq.${normalized}`)
        .limit(1)
        .maybeSingle();
      targetUserId = byPin?.user_id ?? null;
    }

    if (!targetUserId) {
      throw new HttpError(404, "No encontramos un empleado activo con ese DNI, PIN o QR personal.");
    }

    const { data: prof } = await admin
      .from("profiles")
      .select("full_name")
      .eq("user_id", targetUserId)
      .maybeSingle();

    const needsSelfieFlag = Boolean(loc.require_selfie) && !body.selfie_path;
    const { data, error: recordError } = await admin.rpc("record_flexible_attendance", {
      _user: targetUserId,
      _location: loc.id,
      _request: body.request_id || crypto.randomUUID(),
      _qr: null,
      _desired_event: body.desired_event,
      _force: true,
      _verification_method: "kiosk_pin",
      _verification_status: needsSelfieFlag ? "flagged" : "verified",
      _flag_reason: needsSelfieFlag ? "sin_selfie_auditoria" : null,
      _selfie_path: body.selfie_path ?? null,
    });

    if (recordError) {
      throw new HttpError(503, "No se pudo registrar el fichaje desde el kiosko.");
    }

    await audit(admin, user.id, "kiosk.clock", loc.organization_id, targetUserId);
    const firstName = (prof?.full_name || "Empleado").split(" ")[0];
    return response(req, { ...data, employee_name: firstName });
  } catch (e) {
    return failure(req, e);
  }
});
