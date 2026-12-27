export type MpWebhookAction =
  | "activate_mandate"
  | "pause_mandate"
  | "cancel_mandate"
  | "record_payment_approved"
  | "record_payment_rejected"
  | "ignore";

export function parseMpSignatureHeader(
  header: string | null
): { ts: string; v1: string } | null {
  if (!header) return null;
  let ts = "";
  let v1 = "";

  for (const part of header.split(",")) {
    const [rawKey, rawVal] = part.split("=");
    const key = rawKey?.trim();
    const val = rawVal?.trim();
    if (key === "ts" && val) ts = val;
    if (key === "v1" && val) v1 = val.toLowerCase();
  }

  if (!/^\d+$/.test(ts) || !/^[a-f0-9]{64}$/.test(v1)) {
    return null;
  }

  return { ts, v1 };
}

export function buildMpSignatureManifest(params: {
  dataId: string;
  requestId: string;
  ts: string;
}): string {
  return `id:${params.dataId.toLowerCase()};request-id:${params.requestId};ts:${params.ts};`;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyMpWebhookSignature(params: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
  nowSec?: number;
  toleranceSec?: number;
}): Promise<boolean> {
  if (!params.secret || !params.requestId || !params.dataId) return false;
  const parsed = parseMpSignatureHeader(params.signatureHeader);
  if (!parsed) return false;

  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const toleranceSec = params.toleranceSec ?? 300;
  const tsNum = Number(parsed.ts);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > toleranceSec) {
    return false;
  }

  const manifest = buildMpSignatureManifest({
    dataId: params.dataId,
    requestId: params.requestId,
    ts: parsed.ts,
  });

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(params.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(manifest)
  );
  const computedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return timingSafeHexEqual(computedHex, parsed.v1);
}

/**
 * Strictly separates subscription mandate events (`subscription_preapproval`)
 * from actual settled payment events (`payment` / `subscription_authorized_payment`).
 */
export function classifyMpWebhookAction(
  topic: string,
  resourceStatus: string
): MpWebhookAction {
  const t = topic.trim().toLowerCase();
  const s = resourceStatus.trim().toLowerCase();

  if (t === "subscription_preapproval" || t === "preapproval") {
    if (s === "authorized") return "activate_mandate";
    if (s === "paused") return "pause_mandate";
    if (s === "cancelled") return "cancel_mandate";
    return "ignore";
  }

  if (t === "payment" || t === "subscription_authorized_payment") {
    if (s === "approved" || s === "processed") return "record_payment_approved";
    if (s === "rejected" || s === "cancelled" || s === "charged_back" || s === "recycling") {
      return "record_payment_rejected";
    }
    return "ignore";
  }

  return "ignore";
}
