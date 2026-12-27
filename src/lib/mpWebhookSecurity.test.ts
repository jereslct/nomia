import { describe, expect, it } from "vitest";
import {
  buildMpSignatureManifest,
  classifyMpWebhookAction,
  parseMpSignatureHeader,
  verifyMpWebhookSignature,
} from "../../supabase/functions/_shared/mpWebhookSecurity";

async function signHex(manifest: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

describe("mpWebhookSecurity (Mercado Pago HMAC & topic separation)", () => {
  it("parses valid x-signature header and rejects malformed ones", () => {
    const hash = "a".repeat(64);
    expect(parseMpSignatureHeader(`ts=1700000000,v1=${hash}`)).toEqual({
      ts: "1700000000",
      v1: hash,
    });
    expect(parseMpSignatureHeader("ts=abc,v1=123")).toBeNull();
    expect(parseMpSignatureHeader(null)).toBeNull();
  });

  it("verifies valid HMAC-SHA256 webhook signatures and blocks tampering or replay", async () => {
    const secret = "mp-test-secret-0123456789abcdef";
    const nowSec = 1798400000;
    const manifest = buildMpSignatureManifest({
      dataId: "PAY-123ABC",
      requestId: "req-uuid-1",
      ts: String(nowSec),
    });
    expect(manifest).toBe("id:pay-123abc;request-id:req-uuid-1;ts:1798400000;");

    const v1 = await signHex(manifest, secret);
    const header = `ts=${nowSec},v1=${v1}`;

    expect(
      await verifyMpWebhookSignature({
        signatureHeader: header,
        requestId: "req-uuid-1",
        dataId: "PAY-123ABC",
        secret,
        nowSec,
      })
    ).toBe(true);

    // Tampered payload ID
    expect(
      await verifyMpWebhookSignature({
        signatureHeader: header,
        requestId: "req-uuid-1",
        dataId: "PAY-999XYZ",
        secret,
        nowSec,
      })
    ).toBe(false);

    // Expired timestamp (replay outside 300s tolerance)
    expect(
      await verifyMpWebhookSignature({
        signatureHeader: header,
        requestId: "req-uuid-1",
        dataId: "PAY-123ABC",
        secret,
        nowSec: nowSec + 600,
      })
    ).toBe(false);
  });

  it("strictly separates subscription mandate events from payment events", () => {
    expect(classifyMpWebhookAction("subscription_preapproval", "authorized")).toBe("activate_mandate");
    expect(classifyMpWebhookAction("subscription_preapproval", "paused")).toBe("pause_mandate");
    expect(classifyMpWebhookAction("subscription_preapproval", "cancelled")).toBe("cancel_mandate");

    expect(classifyMpWebhookAction("payment", "approved")).toBe("record_payment_approved");
    expect(classifyMpWebhookAction("payment", "rejected")).toBe("record_payment_rejected");
    expect(classifyMpWebhookAction("subscription_authorized_payment", "recycling")).toBe("record_payment_rejected");
    expect(classifyMpWebhookAction("unknown_topic", "approved")).toBe("ignore");
  });
});
