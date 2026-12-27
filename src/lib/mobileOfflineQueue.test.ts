import { describe, expect, it } from "vitest";
import {
  computeBackoffDelayMs,
  createOfflineClockItem,
  enqueueClockItem,
  flushQueueWithSender,
} from "./mobileOfflineQueue";

describe("mobileOfflineQueue", () => {
  const nowMs = Date.parse("2026-12-27T15:00:00.000Z");

  it("enqueues items idempotently by request_id and caps queue length", () => {
    const a = createOfflineClockItem({
      request_id: "11111111-1111-4111-8111-111111111111",
      qr_code: "nomia-static:loc|tok",
      desired_event: "entrada",
    });
    const q1 = enqueueClockItem([], a, 2);
    const q2 = enqueueClockItem(q1, a, 2);
    expect(q2).toHaveLength(1);

    const b = createOfflineClockItem({
      request_id: "22222222-2222-4222-8222-222222222222",
      qr_code: "nomia-static:loc|tok",
      desired_event: "pausa_inicio",
    });
    const c = createOfflineClockItem({
      request_id: "33333333-3333-4333-8333-333333333333",
      qr_code: "nomia-static:loc|tok",
      desired_event: "salida",
    });
    const q3 = enqueueClockItem(enqueueClockItem(q2, b, 2), c, 2);
    expect(q3.map((i) => i.request_id)).toEqual([b.request_id, c.request_id]);
  });

  it("flushes items in FIFO order and clears synced entries", async () => {
    const order: string[] = [];
    const queue = [
      createOfflineClockItem({ request_id: "req-1", qr_code: "qr-1", desired_event: "entrada" }),
      createOfflineClockItem({ request_id: "req-2", qr_code: "qr-2", desired_event: "salida" }),
    ];

    const res = await flushQueueWithSender(
      queue,
      [],
      async (item) => {
        order.push(item.request_id);
        return { ok: true, replayed: item.request_id === "req-2" };
      },
      nowMs,
    );

    expect(order).toEqual(["req-1", "req-2"]);
    expect(res.syncedCount).toBe(2);
    expect(res.remaining).toHaveLength(0);
    expect(res.rejected).toHaveLength(0);
  });

  it("keeps remaining items with exponential backoff on transient network failure", async () => {
    const queue = [
      createOfflineClockItem({ request_id: "req-1", qr_code: "qr-1", desired_event: "entrada" }),
      createOfflineClockItem({ request_id: "req-2", qr_code: "qr-2", desired_event: "salida" }),
    ];

    let calls = 0;
    const res = await flushQueueWithSender(
      queue,
      [],
      async () => {
        calls += 1;
        return { ok: false, transient: true, message: "Sin internet" };
      },
      nowMs,
    );

    expect(calls).toBe(1);
    expect(res.syncedCount).toBe(0);
    expect(res.remaining).toHaveLength(2);
    expect(res.remaining[0].attempts).toBe(1);
    expect(res.remaining[0].next_retry_at).toBe(nowMs + computeBackoffDelayMs(1));
    expect(res.remaining[1].attempts).toBe(0);
  });

  it("moves permanent 4xx rejections aside without blocking valid queued items", async () => {
    const queue = [
      createOfflineClockItem({ request_id: "bad-1", qr_code: "nomia:bad", desired_event: "entrada" }),
      createOfflineClockItem({ request_id: "ok-2", qr_code: "nomia-static:good", desired_event: "salida" }),
    ];

    const res = await flushQueueWithSender(
      queue,
      [],
      async (item) => {
        if (item.request_id === "bad-1") {
          return {
            ok: false,
            code: "INVALID_SIGNATURE",
            status: 400,
            message: "Código QR no auténtico",
          };
        }
        return { ok: true };
      },
      nowMs,
    );

    expect(res.syncedCount).toBe(1);
    expect(res.rejectedCount).toBe(1);
    expect(res.remaining).toHaveLength(0);
    expect(res.rejected[0].reason_code).toBe("INVALID_SIGNATURE");
  });
});
