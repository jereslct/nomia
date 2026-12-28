export const DEFAULT_TIMEZONE = "America/Argentina/Buenos_Aires";

export interface ShiftSchedule {
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  entryToleranceMinutes: number;
  exitToleranceMinutes: number;
}

export interface OrgDayBounds {
  dateKey: string;
  startUtcIso: string;
  endUtcIso: string;
  lookbackUtcIso: string;
}

export interface OrgMonthBounds {
  startUtcIso: string;
  endUtcIso: string;
}

export interface PairedSession<T> {
  entrada: T;
  salida: T;
  durationMinutes: number;
}

function getDatePartsInTimeZone(
  date: Date,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((p) => p.type === type)?.value;
    return value ? Number(value) : 0;
  };

  const rawHour = get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: get("minute"),
    second: get("second"),
  };
}

/**
 * Offset in milliseconds relative to UTC for the given timezone at `utcMs`.
 * Example: America/Argentina/Buenos_Aires returns -10800000 (-3 hours).
 */
export function getTimezoneOffsetMs(
  utcMs: number,
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const parts = getDatePartsInTimeZone(new Date(utcMs), timeZone);
  const asUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const roundedUtcMs = Math.floor(utcMs / 1000) * 1000;
  return asUtcMs - roundedUtcMs;
}

/**
 * Returns YYYY-MM-DD in the organization's timezone (never UTC).
 */
export function toOrgDateKey(
  isoOrDate: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "0000";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Minutes since midnight (0..1439) in the organization's timezone.
 */
export function getOrgTimeMinutes(
  isoOrDate: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const parts = getDatePartsInTimeZone(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

/**
 * UTC ISO boundaries for the current local day in the organization's timezone.
 * Includes a 16-hour lookback to keep overnight shifts open across midnight.
 */
export function getOrgDayBoundsUtc(
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): OrgDayBounds {
  const dateKey = toOrgDateKey(referenceDate, timeZone);
  const [y, m, d] = dateKey.split("-").map(Number);
  const offsetMs = getTimezoneOffsetMs(Date.UTC(y, m - 1, d, 12, 0, 0), timeZone);

  const startMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - offsetMs;
  const endMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - offsetMs;
  const lookbackMs = startMs - 16 * 60 * 60 * 1000;

  return {
    dateKey,
    startUtcIso: new Date(startMs).toISOString(),
    endUtcIso: new Date(endMs).toISOString(),
    lookbackUtcIso: new Date(lookbackMs).toISOString(),
  };
}

/**
 * UTC ISO boundaries for the calendar month of `selectedMonth` in the organization's timezone.
 */
export function getOrgMonthBoundsUtc(
  selectedMonth: Date,
  timeZone: string = DEFAULT_TIMEZONE
): OrgMonthBounds {
  const y = selectedMonth.getFullYear();
  const m = selectedMonth.getMonth();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  const startOffsetMs = getTimezoneOffsetMs(Date.UTC(y, m, 1, 12, 0, 0), timeZone);
  const endOffsetMs = getTimezoneOffsetMs(Date.UTC(y, m, lastDay, 12, 0, 0), timeZone);

  const startMs = Date.UTC(y, m, 1, 0, 0, 0, 0) - startOffsetMs;
  const endMs = Date.UTC(y, m, lastDay, 23, 59, 59, 999) - endOffsetMs;

  return {
    startUtcIso: new Date(startMs).toISOString(),
    endUtcIso: new Date(endMs).toISOString(),
  };
}

/**
 * Sequentially pairs `entrada` and `salida` records up to `maxShiftHours`.
 * Handles shifts that cross 21:00 ART (00:00 UTC) and overnight shifts cleanly.
 * Una fichada que el encargado rechazó no cuenta; con alerta o pendientes sí.
 */
export function pairAttendanceSessions<
  T extends { record_type: string; recorded_at: string; verification_status?: string | null },
>(
  records: T[],
  maxShiftHours: number = 16,
  referenceNowMs?: number
): { pairs: PairedSession<T>[]; openEntry: T | null } {
  const sorted = records
    .filter((r) => r.verification_status !== "rejected")
    .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());

  const maxMs = maxShiftHours * 60 * 60 * 1000;
  const pairs: PairedSession<T>[] = [];
  let currentEntry: T | null = null;

  for (const record of sorted) {
    if (record.record_type === "entrada") {
      currentEntry = record;
    } else if (record.record_type === "salida" && currentEntry) {
      const entryMs = new Date(currentEntry.recorded_at).getTime();
      const exitMs = new Date(record.recorded_at).getTime();
      const diffMs = exitMs - entryMs;
      if (diffMs > 0 && diffMs <= maxMs) {
        pairs.push({
          entrada: currentEntry,
          salida: record,
          durationMinutes: diffMs / (1000 * 60),
        });
        currentEntry = null;
      } else if (diffMs > maxMs) {
        currentEntry = null;
      }
    }
  }

  let openEntry: T | null = currentEntry;
  if (openEntry && referenceNowMs !== undefined) {
    const entryMs = new Date(openEntry.recorded_at).getTime();
    if (referenceNowMs - entryMs > maxMs) {
      openEntry = null;
    }
  }

  return { pairs, openEntry };
}

export function parseWorkShiftToSchedule(shift: {
  start_time: string;
  end_time: string;
  entry_grace_minutes: number;
  exit_grace_minutes: number;
}): ShiftSchedule {
  const [entryH, entryM] = shift.start_time.split(":").map(Number);
  const [exitH, exitM] = shift.end_time.split(":").map(Number);

  return {
    entryHour: entryH || 0,
    entryMinute: entryM || 0,
    exitHour: exitH || 0,
    exitMinute: exitM || 0,
    entryToleranceMinutes: shift.entry_grace_minutes,
    exitToleranceMinutes: shift.exit_grace_minutes,
  };
}

export function resolveEmployeeSchedule(
  userId: string,
  assignedShiftByUser: ReadonlyMap<string, ShiftSchedule>,
  fallbackSchedule: ShiftSchedule
): ShiftSchedule {
  return assignedShiftByUser.get(userId) ?? fallbackSchedule;
}

export function isEntryOnTime(
  recordedAt: string,
  schedule: ShiftSchedule,
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  let recMin = getOrgTimeMinutes(recordedAt, timeZone);
  const limitMin =
    schedule.entryHour * 60 + schedule.entryMinute + schedule.entryToleranceMinutes;

  if (recMin < 360 && schedule.entryHour >= 18) {
    recMin += 1440;
  }

  return recMin <= limitMin;
}

export function isExitEarly(
  recordedAt: string,
  schedule: ShiftSchedule,
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  const recMin = getOrgTimeMinutes(recordedAt, timeZone);
  const entryMin = schedule.entryHour * 60 + schedule.entryMinute;
  const exitMin = schedule.exitHour * 60 + schedule.exitMinute;

  if (exitMin > entryMin) {
    return recMin < exitMin;
  }

  if (recMin >= entryMin) {
    return true;
  }

  return recMin < exitMin;
}
