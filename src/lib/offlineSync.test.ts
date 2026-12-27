import { describe, expect, it } from "vitest";
import {
  evaluateOfflineCaptureWindow,
  isDynamicQrValidAtCapture,
} from "./offlineSync";

describe("offlineSync", () => {
  const nowMs = Date.parse("2026-12-27T15:00:00.000Z");

  it("treats missing captured_at as a live online scan", () => {
    const res = evaluateOfflineCaptureWindow(null, nowMs);
    expect(res).toEqual({
      valid: true,
      isOffline: false,
      isDelayed: false,
      recordedAtIso: null,
      capturedMs: null,
    });
  });

  it("accepts offline scan within 2 minutes without delay flag", () => {
    const captured = new Date(nowMs - 60_000).toISOString();
    const res = evaluateOfflineCaptureWindow(captured, nowMs);
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.isOffline).toBe(true);
      expect(res.isDelayed).toBe(false);
      expect(res.recordedAtIso).toBe(captured);
    }
  });

  it("flags offline scan older than 2 minutes as delayed", () => {
    const captured = new Date(nowMs - 10 * 60_000).toISOString();
    const res = evaluateOfflineCaptureWindow(captured, nowMs);
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.isOffline).toBe(true);
      expect(res.isDelayed).toBe(true);
    }
  });

  it("rejects offline scans older than 24 hours", () => {
    const captured = new Date(nowMs - 25 * 3600_000).toISOString();
    expect(evaluateOfflineCaptureWindow(captured, nowMs)).toEqual({
      valid: false,
      reason: "OFFLINE_TOO_OLD",
    });
  });

  it("rejects future timestamps beyond clock skew tolerance", () => {
    const captured = new Date(nowMs + 5 * 60_000).toISOString();
    expect(evaluateOfflineCaptureWindow(captured, nowMs)).toEqual({
      valid: false,
      reason: "FUTURE_TIMESTAMP",
    });
  });

  it("rejects invalid timestamp strings", () => {
    expect(evaluateOfflineCaptureWindow("not-a-date", nowMs)).toEqual({
      valid: false,
      reason: "INVALID_TIMESTAMP",
    });
  });

  it("validates live and offline-captured dynamic QR expiry windows", () => {
    // Live QR not yet expired
    expect(isDynamicQrValidAtCapture(nowMs + 30_000, null, nowMs)).toEqual({
      ok: true,
      usedOfflineWindow: false,
    });

    // Expired now, but captured while QR was valid 5 min ago
    const expiredAt = nowMs - 5 * 60_000;
    const capturedAt = expiredAt - 10_000;
    expect(isDynamicQrValidAtCapture(expiredAt, capturedAt, nowMs)).toEqual({
      ok: true,
      usedOfflineWindow: true,
    });

    // Expired now and captured well after expiry
    expect(isDynamicQrValidAtCapture(expiredAt, expiredAt + 120_000, nowMs)).toEqual({
      ok: false,
      usedOfflineWindow: false,
    });

    // Expired now without offline timestamp
    expect(isDynamicQrValidAtCapture(expiredAt, null, nowMs)).toEqual({
      ok: false,
      usedOfflineWindow: false,
    });
  });
});
