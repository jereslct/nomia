export const AR_TZ = "America/Argentina/Buenos_Aires";

export type RawAttendanceRow = {
  id: string;
  user_id: string;
  location_id: string;
  record_type: string;
  recorded_at: string;
  verification_status?: string | null;
  verification_method?: string | null;
  flag_reason?: string | null;
};

export type LaborSummaryTotals = {
  totalHours: number;
  normalHours: number;
  extra50Hours: number;
  extra100Hours: number;
  nightHours: number;
  restAlerts: number;
  openShift: boolean;
};

// Public national holidays Argentina 2026-2027 (fixed dates, synced with web laborEngineAr.ts)
const AR_HOLIDAYS = new Set([
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-03-24", "2026-04-02", "2026-04-03",
  "2026-05-01", "2026-05-25", "2026-06-15", "2026-06-20", "2026-07-09", "2026-08-17",
  "2026-10-12", "2026-11-23", "2026-12-08", "2026-12-25",
  "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-24", "2027-03-26", "2027-04-02",
  "2027-05-01", "2027-05-25", "2027-06-20", "2027-07-09", "2027-08-16", "2027-10-11",
  "2027-11-22", "2027-12-08", "2027-12-25",
]);

function toArOffsetDate(iso: string): Date {
  // Argentina has fixed UTC-3 with no DST since 2009
  return new Date(Date.parse(iso) - 3 * 3600_000);
}

export function arDateKey(iso: string): string {
  const d = toArOffsetDate(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatArTime(iso: string): string {
  const d = toArOffsetDate(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatArDateTime(iso: string): string {
  const d = toArOffsetDate(iso);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day}/${m} ${hh}:${mm}`;
}

export function getArMonthBounds(yearMonth: string): { startIso: string; endIso: string } {
  const [y, m] = yearMonth.split("-").map(Number);
  const startUtc = Date.UTC(y, m - 1, 1, 3, 0, 0);
  const endUtc = Date.UTC(y, m, 1, 3, 0, 0) - 1;
  return {
    startIso: new Date(startUtc).toISOString(),
    endIso: new Date(endUtc).toISOString(),
  };
}

export function currentArYearMonth(): string {
  const key = arDateKey(new Date().toISOString());
  return key.slice(0, 7);
}

export function currentArTodayStartIso(): string {
  const key = arDateKey(new Date().toISOString());
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 3, 0, 0)).toISOString();
}

export function summarizeLaborLct(records: RawAttendanceRow[]): LaborSummaryTotals {
  // Una fichada que el encargado rechazó no cuenta. Las demás (con alerta o pendientes) sí.
  const sorted = records.filter((r) => r.verification_status !== "rejected").sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
  );

  let activeStartMs: number | null = null;
  let lastExitMs: number | null = null;
  let paused = false;
  let restAlerts = 0;

  const dayWorkedMs = new Map<string, number>();
  let extra100Ms = 0;
  let nightMs = 0;

  function accumulateSegment(startMs: number, endMs: number) {
    if (endMs <= startMs) return;
    // Split in 15-minute buckets for accurate night (21-06h) & Saturday post-13h / Sunday / Holiday AR rules
    const step = 15 * 60_000;
    let cursor = startMs;
    while (cursor < endMs) {
      const next = Math.min(cursor + step, endMs);
      const dur = next - cursor;
      const ar = new Date(cursor - 3 * 3600_000);
      const dateStr = `${ar.getUTCFullYear()}-${String(ar.getUTCMonth() + 1).padStart(2, "0")}-${String(ar.getUTCDate()).padStart(2, "0")}`;
      const dow = ar.getUTCDay(); // 0=Sun, 6=Sat
      const hour = ar.getUTCHours();

      if (hour >= 21 || hour < 6) {
        nightMs += dur;
      }

      const is100 =
        AR_HOLIDAYS.has(dateStr) ||
        dow === 0 ||
        (dow === 6 && hour >= 13);

      if (is100) {
        extra100Ms += dur;
      } else {
        dayWorkedMs.set(dateStr, (dayWorkedMs.get(dateStr) ?? 0) + dur);
      }

      cursor = next;
    }
  }

  for (const row of sorted) {
    const ms = Date.parse(row.recorded_at);
    if (!Number.isFinite(ms)) continue;

    if (row.record_type === "entrada") {
      if (lastExitMs !== null && ms - lastExitMs > 0 && ms - lastExitMs < 12 * 3600_000) {
        restAlerts += 1;
      }
      activeStartMs = ms;
      paused = false;
    } else if (row.record_type === "pausa_inicio") {
      if (activeStartMs !== null && !paused) {
        accumulateSegment(activeStartMs, ms);
        activeStartMs = null;
        paused = true;
      }
    } else if (row.record_type === "pausa_fin" && paused) {
      activeStartMs = ms;
      paused = false;
    } else if (row.record_type === "salida") {
      if (activeStartMs !== null && !paused) {
        accumulateSegment(activeStartMs, ms);
      }
      activeStartMs = null;
      paused = false;
      lastExitMs = ms;
    }
  }

  let normalMs = 0;
  let extra50Ms = 0;
  const eightHoursMs = 8 * 3600_000;
  for (const worked of dayWorkedMs.values()) {
    if (worked > eightHoursMs) {
      normalMs += eightHoursMs;
      extra50Ms += worked - eightHoursMs;
    } else {
      normalMs += worked;
    }
  }

  const totalMs = normalMs + extra50Ms + extra100Ms;
  const round2 = (ms: number) => Math.round((ms / 3600_000) * 100) / 100;

  return {
    totalHours: round2(totalMs),
    normalHours: round2(normalMs),
    extra50Hours: round2(extra50Ms),
    extra100Hours: round2(extra100Ms),
    nightHours: round2(nightMs),
    restAlerts,
    openShift: activeStartMs !== null || paused,
  };
}

export function countWeekdaysInclusive(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T12:00:00Z`);
  const end = new Date(`${endIso}T12:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
    return 0;
  }
  let count = 0;
  const cur = new Date(start.getTime());
  while (cur <= end) {
    const dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6) count += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function formatRecordTypeLabel(typ: string): string {
  switch (typ) {
    case "entrada":
      return "Entrada";
    case "salida":
      return "Salida";
    case "pausa_inicio":
      return "Inicio pausa";
    case "pausa_fin":
      return "Fin pausa";
    default:
      return typ;
  }
}
