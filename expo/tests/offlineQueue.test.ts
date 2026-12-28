import { beforeEach, describe, expect, mock, test } from "bun:test";

const store = new Map<string, string>();
let reply: () => Promise<{ data: unknown; error: unknown }>;

mock.module("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
mock.module("@/lib/cipherStorage", () => ({
  encryptedStorage: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
  },
}));
mock.module("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: () => reply() } },
}));

const { enqueueOfflineScan, flushOfflineQueue, loadRejectedScans } = await import("../lib/offlineQueue");

const httpError = (status: number, body: unknown) => ({
  data: null,
  error: { message: "Edge Function returned a non-2xx status code", context: Response.json(body, { status }) },
});

beforeEach(async () => {
  store.clear();
  await enqueueOfflineScan({ qr_code: "nomia:demo", desired_event: "auto" });
});

describe("reintento de la cola offline", () => {
  test("un 400 se descarta con el motivo del servidor", async () => {
    reply = async () => httpError(400, { error: "Código QR expirado", code: "QR_EXPIRED" });
    expect(await flushOfflineQueue()).toMatchObject({ rejectedCount: 1, remainingCount: 0 });
    expect((await loadRejectedScans())[0]).toMatchObject({ reason_code: "QR_EXPIRED", message: "Código QR expirado" });
  });

  test("un 200 sin éxito también es un rechazo, no se reintenta para siempre", async () => {
    reply = async () => ({ data: { success: false, code: "REENTRY_CONFIRMATION_NEEDED", message: "Ya fichaste" }, error: null });
    expect(await flushOfflineQueue()).toMatchObject({ rejectedCount: 1, remainingCount: 0 });
  });

  test("sin red o con el servidor caído queda en la cola", async () => {
    reply = async () => ({ data: null, error: { message: "Failed to send", context: new TypeError("Network") } });
    expect(await flushOfflineQueue()).toMatchObject({ rejectedCount: 0, remainingCount: 1 });
    store.clear();
    await enqueueOfflineScan({ qr_code: "nomia:demo", desired_event: "auto" });
    reply = async () => httpError(503, { error: "Servicio no disponible" });
    expect(await flushOfflineQueue()).toMatchObject({ rejectedCount: 0, remainingCount: 1 });
  });
});
