export type OfflineCaptureEvaluation =
  | {
      valid: true;
      isOffline: boolean;
      isDelayed: boolean;
      recordedAtIso: string | null;
      capturedMs: number | null;
    }
  | {
      valid: false;
      reason: "INVALID_TIMESTAMP" | "FUTURE_TIMESTAMP" | "OFFLINE_TOO_OLD";
    };

export const OFFLINE_DELAY_FLAG_MS = 120_000; // 2 minutes
export const OFFLINE_MAX_AGE_MS = 24 * 3600_000; // 24 hours
export const OFFLINE_FUTURE_SKEW_MS = 60_000; // 1 minute clock skew tolerance

export function evaluateOfflineCaptureWindow(
  capturedAtIso?: string | null,
  nowMs: number = Date.now(),
): OfflineCaptureEvaluation {
  if (!capturedAtIso) {
    return {
      valid: true,
      isOffline: false,
      isDelayed: false,
      recordedAtIso: null,
      capturedMs: null,
    };
  }

  const capturedMs = Date.parse(capturedAtIso);
  if (!Number.isFinite(capturedMs)) {
    return { valid: false, reason: "INVALID_TIMESTAMP" };
  }

  if (capturedMs > nowMs + OFFLINE_FUTURE_SKEW_MS) {
    return { valid: false, reason: "FUTURE_TIMESTAMP" };
  }

  const ageMs = nowMs - capturedMs;
  if (ageMs > OFFLINE_MAX_AGE_MS) {
    return { valid: false, reason: "OFFLINE_TOO_OLD" };
  }

  return {
    valid: true,
    isOffline: true,
    isDelayed: ageMs > OFFLINE_DELAY_FLAG_MS,
    recordedAtIso: new Date(capturedMs).toISOString(),
    capturedMs,
  };
}

export function isDynamicQrValidAtCapture(
  expiryMs: number,
  capturedMs: number | null,
  nowMs: number = Date.now(),
): { ok: boolean; usedOfflineWindow: boolean } {
  if (nowMs <= expiryMs) {
    return { ok: true, usedOfflineWindow: false };
  }

  if (
    capturedMs !== null &&
    capturedMs <= expiryMs + 30_000 &&
    capturedMs >= expiryMs - 15 * 60_000 &&
    nowMs - capturedMs <= OFFLINE_MAX_AGE_MS
  ) {
    return { ok: true, usedOfflineWindow: true };
  }

  return { ok: false, usedOfflineWindow: false };
}
