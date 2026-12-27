import { randomUUID } from "expo-crypto";
import { supabase } from "@/integrations/supabase/client";
import { encryptedStorage } from "@/lib/cipherStorage";

export type AttendanceEventChoice =
  | "auto"
  | "entrada"
  | "pausa_inicio"
  | "pausa_fin"
  | "salida";

export type OfflineGpsFix = {
  lat: number;
  lng: number;
  accuracy: number;
};

export type OfflineClockItem = {
  request_id: string;
  qr_code: string;
  desired_event: AttendanceEventChoice;
  captured_at: string;
  gps: OfflineGpsFix | null;
  attempts: number;
  last_error: string | null;
  next_retry_at: number;
};

export type RejectedClockItem = {
  request_id: string;
  qr_code: string;
  desired_event: AttendanceEventChoice;
  captured_at: string;
  reason_code: string;
  message: string;
  rejected_at: string;
};

const QUEUE_KEY = "nomia.offline.attendance.v1";
const REJECTED_KEY = "nomia.offline.rejected.v1";
const MAX_ITEMS = 50;

const PERMANENT_CODES = new Set([
  "INVALID_SIGNATURE",
  "INVALID_FORMAT",
  "INVALID_STRUCTURE",
  "MODE_MISMATCH",
  "USER_NOT_IN_ORG",
  "OFFLINE_TOO_OLD",
  "FUTURE_TIMESTAMP",
  "INVALID_TIMESTAMP",
  "QR_EXPIRED",
  "QR_NOT_FOUND",
  "SELF_GENERATED_QR",
]);

function backoffMs(attempts: number): number {
  const capped = Math.min(Math.max(attempts, 1), 6);
  return Math.min(10_000 * 2 ** (capped - 1), 5 * 60_000);
}

export async function loadOfflineQueue(): Promise<OfflineClockItem[]> {
  const raw = await encryptedStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineClockItem[]) : [];
  } catch {
    return [];
  }
}

async function saveOfflineQueue(queue: OfflineClockItem[]): Promise<void> {
  if (queue.length === 0) {
    await encryptedStorage.removeItem(QUEUE_KEY);
    return;
  }
  await encryptedStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export async function loadRejectedScans(): Promise<RejectedClockItem[]> {
  const raw = await encryptedStorage.getItem(REJECTED_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RejectedClockItem[]) : [];
  } catch {
    return [];
  }
}

async function saveRejectedScans(items: RejectedClockItem[]): Promise<void> {
  if (items.length === 0) {
    await encryptedStorage.removeItem(REJECTED_KEY);
    return;
  }
  await encryptedStorage.setItem(REJECTED_KEY, JSON.stringify(items.slice(0, 30)));
}

export async function clearRejectedScans(): Promise<void> {
  await encryptedStorage.removeItem(REJECTED_KEY);
}

export async function enqueueOfflineScan(params: {
  qr_code: string;
  desired_event: AttendanceEventChoice;
  gps?: OfflineGpsFix | null;
  request_id?: string;
  captured_at?: string;
}): Promise<OfflineClockItem[]> {
  const current = await loadOfflineQueue();
  const reqId = params.request_id ?? randomUUID();
  if (current.some((item) => item.request_id === reqId)) {
    return current;
  }

  const entry: OfflineClockItem = {
    request_id: reqId,
    qr_code: params.qr_code,
    desired_event: params.desired_event,
    captured_at: params.captured_at ?? new Date().toISOString(),
    gps: params.gps ?? null,
    attempts: 0,
    last_error: null,
    next_retry_at: 0,
  };

  const next = [...current, entry].slice(-MAX_ITEMS);
  await saveOfflineQueue(next);
  return next;
}

let flushInFlight = false;

export async function flushOfflineQueue(): Promise<{
  syncedCount: number;
  rejectedCount: number;
  remainingCount: number;
}> {
  if (flushInFlight) {
    const current = await loadOfflineQueue();
    return { syncedCount: 0, rejectedCount: 0, remainingCount: current.length };
  }

  flushInFlight = true;
  try {
    const queue = await loadOfflineQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, rejectedCount: 0, remainingCount: 0 };
    }

    const rejected = await loadRejectedScans();
    const remaining: OfflineClockItem[] = [];
    const nextRejected: RejectedClockItem[] = [...rejected];
    const nowMs = Date.now();
    let syncedCount = 0;
    let rejectedCount = 0;
    let networkDown = false;

    for (const item of queue) {
      if (networkDown || item.next_retry_at > nowMs) {
        remaining.push(item);
        continue;
      }

      try {
        const { data, error } = await supabase.functions.invoke("validate-qr-scan", {
          body: {
            qr_code: item.qr_code,
            request_id: item.request_id,
            desired_event: item.desired_event,
            captured_at: item.captured_at,
            gps: item.gps,
          },
        });

        const payload = data as { success?: boolean; replayed?: boolean; code?: string; error?: string } | null;
        if (!error && (payload?.success || payload?.replayed)) {
          syncedCount += 1;
          continue;
        }

        const code = payload?.code ?? "";
        const message = payload?.error ?? error?.message ?? "Error al sincronizar";
        const status = (error as { context?: { status?: number } } | null)?.context?.status;

        const isPermanent =
          (code && PERMANENT_CODES.has(code)) ||
          (typeof status === "number" && status >= 400 && status < 500 && status !== 429 && status !== 401 && status !== 408);

        if (isPermanent) {
          nextRejected.unshift({
            request_id: item.request_id,
            qr_code: item.qr_code,
            desired_event: item.desired_event,
            captured_at: item.captured_at,
            reason_code: code || "REJECTED",
            message,
            rejected_at: new Date(nowMs).toISOString(),
          });
          rejectedCount += 1;
          continue;
        }

        const nextAttempts = item.attempts + 1;
        remaining.push({
          ...item,
          attempts: nextAttempts,
          last_error: message,
          next_retry_at: nowMs + backoffMs(nextAttempts),
        });
        networkDown = true;
      } catch (err) {
        const nextAttempts = item.attempts + 1;
        remaining.push({
          ...item,
          attempts: nextAttempts,
          last_error: err instanceof Error ? err.message : "Sin conexión",
          next_retry_at: nowMs + backoffMs(nextAttempts),
        });
        networkDown = true;
      }
    }

    await saveOfflineQueue(remaining);
    if (rejectedCount > 0) {
      await saveRejectedScans(nextRejected);
    }

    return {
      syncedCount,
      rejectedCount,
      remainingCount: remaining.length,
    };
  } finally {
    flushInFlight = false;
  }
}
