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

export type SyncSendResult =
  | { ok: true; replayed?: boolean; verification_status?: string }
  | { ok: false; code?: string; message?: string; status?: number; transient?: boolean };

export const OFFLINE_QUEUE_MAX_ITEMS = 50;

export const PERMANENT_ERROR_CODES = new Set([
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

export function createOfflineClockItem(params: {
  request_id: string;
  qr_code: string;
  desired_event: AttendanceEventChoice;
  captured_at?: string;
  gps?: OfflineGpsFix | null;
}): OfflineClockItem {
  return {
    request_id: params.request_id,
    qr_code: params.qr_code,
    desired_event: params.desired_event,
    captured_at: params.captured_at ?? new Date().toISOString(),
    gps: params.gps ?? null,
    attempts: 0,
    last_error: null,
    next_retry_at: 0,
  };
}

export function enqueueClockItem(
  queue: OfflineClockItem[],
  item: OfflineClockItem,
  maxItems: number = OFFLINE_QUEUE_MAX_ITEMS,
): OfflineClockItem[] {
  if (queue.some((existing) => existing.request_id === item.request_id)) {
    return queue;
  }
  const next = [...queue, item];
  if (next.length > maxItems) {
    return next.slice(next.length - maxItems);
  }
  return next;
}

export function computeBackoffDelayMs(attempts: number): number {
  const capped = Math.min(Math.max(attempts, 1), 6);
  return Math.min(10_000 * 2 ** (capped - 1), 5 * 60_000);
}

export function isPermanentSyncError(res: Extract<SyncSendResult, { ok: false }>): boolean {
  if (res.transient === true) return false;
  if (res.code && PERMANENT_ERROR_CODES.has(res.code)) return true;
  if (typeof res.status === "number" && res.status >= 400 && res.status < 500 && res.status !== 429 && res.status !== 401 && res.status !== 408) {
    return true;
  }
  return false;
}

export async function flushQueueWithSender(
  queue: OfflineClockItem[],
  rejected: RejectedClockItem[],
  send: (item: OfflineClockItem) => Promise<SyncSendResult>,
  nowMs: number = Date.now(),
): Promise<{
  remaining: OfflineClockItem[];
  rejected: RejectedClockItem[];
  syncedCount: number;
  rejectedCount: number;
}> {
  const remaining: OfflineClockItem[] = [];
  const nextRejected: RejectedClockItem[] = [...rejected];
  let syncedCount = 0;
  let rejectedCount = 0;
  let networkDown = false;

  for (const item of queue) {
    if (networkDown || item.next_retry_at > nowMs) {
      remaining.push(item);
      continue;
    }

    let result: SyncSendResult;
    try {
      result = await send(item);
    } catch (err) {
      result = {
        ok: false,
        transient: true,
        message: err instanceof Error ? err.message : "Sin conexión",
      };
    }

    if (result.ok) {
      syncedCount += 1;
      continue;
    }

    const failed = result as Extract<SyncSendResult, { ok: false }>;
    if (isPermanentSyncError(failed)) {
      nextRejected.unshift({
        request_id: item.request_id,
        qr_code: item.qr_code,
        desired_event: item.desired_event,
        captured_at: item.captured_at,
        reason_code: failed.code ?? "REJECTED",
        message: failed.message ?? "No se pudo validar la fichada offline",
        rejected_at: new Date(nowMs).toISOString(),
      });
      rejectedCount += 1;
      continue;
    }

    const nextAttempts = item.attempts + 1;
    remaining.push({
      ...item,
      attempts: nextAttempts,
      last_error: failed.message ?? "Error temporal de conexión",
      next_retry_at: nowMs + computeBackoffDelayMs(nextAttempts),
    });

    // Preserve FIFO order on transient outage without hammering the network
    networkDown = true;
  }

  return {
    remaining,
    rejected: nextRejected.slice(0, 30),
    syncedCount,
    rejectedCount,
  };
}
