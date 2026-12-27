import { createClient } from "npm:@supabase/supabase-js@2";
import {
  classifyMpWebhookAction,
  verifyMpWebhookSignature,
} from "../_shared/mpWebhookSecurity.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mpSecret = Deno.env.get("MP_WEBHOOK_SECRET");
  const mpToken = Deno.env.get("MP_ACCESS_TOKEN");

  if (!supabaseUrl || !serviceKey || !mpSecret || !mpToken) {
    return json({ error: "Webhook service unavailable" }, 503);
  }

  const url = new URL(req.url);
  const rawBody = (await req.json().catch(() => ({}))) as {
    id?: string | number;
    type?: string;
    topic?: string;
    action?: string;
    data?: { id?: string | number };
  };

  const dataId = String(url.searchParams.get("data.id") || rawBody?.data?.id || rawBody?.id || "").trim();
  const topic = String(url.searchParams.get("type") || rawBody?.type || rawBody?.topic || "").trim();
  const requestId = req.headers.get("x-request-id");
  const signatureHeader = req.headers.get("x-signature");

  const validSignature = await verifyMpWebhookSignature({
    signatureHeader,
    requestId,
    dataId,
    secret: mpSecret,
  });

  if (!validSignature) {
    return json({ error: "Invalid webhook signature" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const eventId = `${topic || "unknown"}:${dataId}:${rawBody?.action || requestId || "evt"}`;

  // Idempotency guard: ignore already-processed webhook events
  const { error: insertErr } = await admin.from("billing_webhook_events").insert({
    provider: "mercadopago",
    event_id: eventId,
    topic: topic || "unknown",
    resource_id: dataId || null,
    signature_valid: true,
    payload: { topic, action: rawBody?.action || null, data_id: dataId || null },
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      return json({ received: true, duplicate: true }, 200);
    }
    return json({ error: "Could not record event" }, 503);
  }

  const isPaymentTopic = topic === "payment" || topic === "subscription_authorized_payment";
  const endpoint = isPaymentTopic
    ? `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`
    : `https://api.mercadopago.com/preapproval/${encodeURIComponent(dataId)}`;

  const resourceResp = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${mpToken}` },
  });

  if (!resourceResp.ok) {
    return json({ error: "Failed to fetch Mercado Pago resource" }, 502);
  }

  const resource = (await resourceResp.json()) as {
    status?: string;
    external_reference?: string;
    preapproval_id?: string;
  };

  const action = classifyMpWebhookAction(topic, resource.status || "");
  const externalRef = resource.external_reference || "";
  const orgIdFromRef = externalRef.split(":")[0] || null;
  const preapprovalId = isPaymentTopic ? resource.preapproval_id || null : dataId;

  let targetQuery = admin.from("organization_subscriptions").select("organization_id");
  if (preapprovalId) {
    targetQuery = targetQuery.eq("mp_preapproval_id", preapprovalId);
  } else if (orgIdFromRef) {
    targetQuery = targetQuery.eq("organization_id", orgIdFromRef);
  } else {
    return json({ received: true, action: "ignored_no_org" }, 200);
  }

  const { data: subRow } = await targetQuery.maybeSingle();
  const orgId = subRow?.organization_id || orgIdFromRef;
  if (!orgId) {
    return json({ received: true, action: "ignored_unknown_org" }, 200);
  }

  const nowIso = new Date().toISOString();
  if (action === "activate_mandate" || action === "record_payment_approved") {
    const nextPeriod = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
    await admin
      .from("organization_subscriptions")
      .update({
        status: "active",
        grace_until: null,
        current_period_end: action === "record_payment_approved" ? nextPeriod : undefined,
        updated_at: nowIso,
      })
      .eq("organization_id", orgId);
  } else if (action === "record_payment_rejected") {
    const graceUntil = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    await admin
      .from("organization_subscriptions")
      .update({
        status: "past_due",
        grace_until: graceUntil,
        updated_at: nowIso,
      })
      .eq("organization_id", orgId);
  } else if (action === "pause_mandate") {
    await admin
      .from("organization_subscriptions")
      .update({ status: "paused", updated_at: nowIso })
      .eq("organization_id", orgId);
  } else if (action === "cancel_mandate") {
    await admin
      .from("organization_subscriptions")
      .update({ status: "cancelled", cancelled_at: nowIso, updated_at: nowIso })
      .eq("organization_id", orgId);
  }

  await admin.from("security_audit_events").insert({
    actor_id: null,
    event: `billing.webhook.${action}`,
    organization_id: orgId,
    resource_id: null,
  });

  return json({ received: true, action }, 200);
});
