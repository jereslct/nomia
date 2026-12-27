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
    organization_id: z.string().uuid(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

function generateCancellationCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `BAJA-${datePart}-${randPart}`;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const { caller, admin, user } = await authenticate(req);
    await requireAdmin(caller, user.id);
    const body = await parseBody(req, schema);
    const org = await orgAccess(admin, body.organization_id, user.id, true);
    await quota(admin, user.id, "subscription.manage");

    const { data: sub } = await admin
      .from("organization_subscriptions")
      .select("id, mp_preapproval_id, status")
      .eq("organization_id", org.id)
      .maybeSingle();

    let mpCancelled = false;
    const mpToken = Deno.env.get("MP_ACCESS_TOKEN");

    if (sub?.mp_preapproval_id && mpToken) {
      const mpResp = await fetch(
        `https://api.mercadopago.com/preapproval/${encodeURIComponent(sub.mp_preapproval_id)}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${mpToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: "cancelled" }),
        }
      );
      if (!mpResp.ok) {
        throw new HttpError(502, "No se pudo cancelar en Mercado Pago. Intentá nuevamente.");
      }
      mpCancelled = true;
    }

    const code = generateCancellationCode();
    const nowIso = new Date().toISOString();

    await admin.from("subscription_cancellation_requests").insert({
      organization_id: org.id,
      requested_by: user.id,
      reason: body.reason || null,
      confirmation_code: code,
      mp_cancelled: mpCancelled,
    });

    if (sub) {
      await admin
        .from("organization_subscriptions")
        .update({
          status: "cancelled",
          cancelled_at: nowIso,
          cancellation_code: code,
          updated_at: nowIso,
        })
        .eq("organization_id", org.id);
    }

    await audit(admin, user.id, "subscription.cancelled", org.id, sub?.id ?? null);
    return response(req, {
      success: true,
      confirmation_code: code,
      mp_cancelled: mpCancelled,
      cancelled_at: nowIso,
    });
  } catch (e) {
    return failure(req, e);
  }
});
