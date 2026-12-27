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
  APP_ORIGIN,
} from "../_shared/security.ts";

const PLAN_PRICING = {
  inicial: { name: "Nomia Comercio Inicial (1-10 emp)", monthly: 24900, annual: 249000, limit: 10 },
  pyme: { name: "Nomia PyME / Gastronomía (11-25 emp)", monthly: 49900, annual: 499000, limit: 25 },
  cadena: { name: "Nomia Cadena / Multi-local (26-50 emp)", monthly: 84900, annual: 849000, limit: 50 },
  mayorista: { name: "Nomia Mayorista / Franquicia (51+ emp)", monthly: 139000, annual: 1390000, limit: 100 },
} as const;

const schema = z
  .object({
    organization_id: z.string().uuid(),
    plan_code: z.enum(["inicial", "pyme", "cadena", "mayorista"]),
    billing_cycle: z.enum(["monthly", "annual"]).default("monthly"),
    payer_email: z.string().trim().toLowerCase().email().max(254),
  })
  .strict();

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const { caller, admin, user } = await authenticate(req);
    await requireAdmin(caller, user.id);
    const body = await parseBody(req, schema);
    const org = await orgAccess(admin, body.organization_id, user.id, true);
    await quota(admin, user.id, "subscription.manage");

    const mpToken = Deno.env.get("MP_ACCESS_TOKEN");
    if (!mpToken) {
      throw new HttpError(
        503,
        "La pasarela de Mercado Pago todavía no está configurada en este entorno.",
        "BILLING_NOT_CONFIGURED"
      );
    }

    const plan = PLAN_PRICING[body.plan_code];
    const isAnnual = body.billing_cycle === "annual";
    const transactionAmount = isAnnual ? plan.annual : plan.monthly;
    const frequency = isAnnual ? 12 : 1;

    const mpResp = await fetch("https://api.mercadopago.com/preapproval", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mpToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        reason: `${plan.name} (${isAnnual ? "Anual" : "Mensual"})`,
        external_reference: `${org.id}:${body.plan_code}:${body.billing_cycle}`,
        payer_email: body.payer_email,
        back_url: `${APP_ORIGIN}/admin/suscripcion?mp_return=1`,
        status: "pending",
        auto_recurring: {
          frequency,
          frequency_type: "months",
          transaction_amount: transactionAmount,
          currency_id: "ARS",
        },
      }),
    });

    const mpData = (await mpResp.json().catch(() => ({}))) as {
      id?: string;
      init_point?: string;
      sandbox_init_point?: string;
    };

    if (!mpResp.ok || !mpData.id || (!mpData.init_point && !mpData.sandbox_init_point)) {
      throw new HttpError(502, "No se pudo iniciar la suscripción en Mercado Pago.", "MP_ERROR");
    }

    const { error: upsertErr } = await admin.from("organization_subscriptions").upsert(
      {
        organization_id: org.id,
        plan_code: body.plan_code,
        billing_cycle: body.billing_cycle,
        employee_limit: plan.limit,
        price_ars: transactionAmount,
        mp_preapproval_id: mpData.id,
        mp_payer_email: body.payer_email,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id" }
    );

    if (upsertErr) {
      throw new HttpError(503, "No se pudo guardar el estado de la suscripción.");
    }

    await audit(admin, user.id, "subscription.create_checkout", org.id, mpData.id);
    return response(req, {
      success: true,
      preapproval_id: mpData.id,
      init_point: mpData.init_point || mpData.sandbox_init_point,
    });
  } catch (e) {
    return failure(req, e);
  }
});
