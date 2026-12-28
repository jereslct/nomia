import { expect, test } from "bun:test";
import { readScanFailure } from "../lib/scanError";

const http = (status: number, body: unknown = {}) => ({ context: Response.json(body, { status }) });

test("400 y 403 son rechazos, con el motivo del cuerpo", async () => {
  for (const status of [400, 403]) {
    const res = await readScanFailure(null, http(status, { error: "Cartel QR no auténtico", code: "INVALID_SIGNATURE" }));
    expect(res).toEqual({ kind: "rejected", code: "INVALID_SIGNATURE", message: "Cartel QR no auténtico" });
  }
});

test("solo la falta de respuesta cuenta como sin conexión", async () => {
  expect((await readScanFailure(null, { context: new TypeError("Network") })).kind).toBe("offline");
  for (const status of [401, 408, 429, 500, 503]) {
    expect((await readScanFailure(null, http(status))).kind).toBe("server");
  }
});
