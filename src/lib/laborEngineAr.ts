import { DEFAULT_TIMEZONE, getOrgTimeMinutes, toOrgDateKey } from "./attendanceTime";

export type AttendanceEventType = "entrada" | "pausa_inicio" | "pausa_fin" | "salida";

export interface LaborAttendanceRecord {
  id?: string;
  user_id: string;
  record_type: string;
  recorded_at: string;
  location_id?: string;
  location_name?: string;
  verification_status?: string;
}

export interface LaborRulesAr {
  timeZone: string;
  maxDailyRegularMinutes: number;
  maxWeeklyRegularMinutes: number;
  nightStartMinute: number;
  nightEndMinute: number;
  nightBonusMinutesPerHour: number;
  saturday100StartMinute: number;
  minInterShiftRestMinutes: number;
  maxSessionHours: number;
  activeDays: ReadonlySet<number>;
  forceWeekend100: boolean;
  holidays: ReadonlySet<string>;
}

export const DEFAULT_AR_HOLIDAYS: ReadonlySet<string> = new Set([
  // 2026 feriados nacionales Argentina
  "2026-01-01",
  "2026-02-16",
  "2026-02-17",
  "2026-03-24",
  "2026-04-02",
  "2026-04-03",
  "2026-05-01",
  "2026-05-25",
  "2026-06-17",
  "2026-06-20",
  "2026-07-09",
  "2026-08-17",
  "2026-10-12",
  "2026-11-20",
  "2026-12-08",
  "2026-12-25",
  // 2027 feriados nacionales Argentina
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-24",
  "2027-03-26",
  "2027-04-02",
  "2027-05-01",
  "2027-05-25",
  "2027-06-17",
  "2027-06-20",
  "2027-07-09",
  "2027-08-16",
  "2027-10-11",
  "2027-11-20",
  "2027-12-08",
  "2027-12-25",
]);

export const DEFAULT_LABOR_RULES_AR: LaborRulesAr = {
  timeZone: DEFAULT_TIMEZONE,
  maxDailyRegularMinutes: 8 * 60,
  maxWeeklyRegularMinutes: 48 * 60,
  nightStartMinute: 21 * 60,
  nightEndMinute: 6 * 60,
  nightBonusMinutesPerHour: 8,
  saturday100StartMinute: 13 * 60,
  minInterShiftRestMinutes: 12 * 60,
  maxSessionHours: 16,
  activeDays: new Set([1, 2, 3, 4, 5, 6]),
  forceWeekend100: true,
  holidays: DEFAULT_AR_HOLIDAYS,
};

export interface RestViolation {
  userId: string;
  previousExitAt: string;
  nextEntryAt: string;
  restMinutes: number;
  requiredMinutes: number;
}

export interface DailyLaborBreakdown {
  dateKey: string;
  firstEntryAt: string | null;
  lastExitAt: string | null;
  workedMinutes: number;
  pauseMinutes: number;
  regularMinutes: number;
  overtime50Minutes: number;
  overtime100Minutes: number;
  nightMinutes: number;
  nightBonusMinutes: number;
  isHolidayOrSunday: boolean;
}

export interface EmployeeLaborSummary {
  userId: string;
  daysWorked: number;
  workedMinutes: number;
  pauseMinutes: number;
  regularMinutes: number;
  overtime50Minutes: number;
  overtime100Minutes: number;
  nightMinutes: number;
  nightBonusMinutes: number;
  restViolations: RestViolation[];
  daily: DailyLaborBreakdown[];
}

interface TimeInterval {
  startMs: number;
  endMs: number;
}

interface WorkSession {
  entryAt: string;
  exitAt: string;
  dateKey: string;
  workedIntervals: TimeInterval[];
  pauseMinutes: number;
}

function getDayOfWeekFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

function getIsoWeekKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() - (day - 1));
  const wy = dt.getUTCFullYear();
  const wm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const wd = String(dt.getUTCDate()).padStart(2, "0");
  return `${wy}-${wm}-${wd}`;
}

function isNightMinute(localMinute: number, rules: LaborRulesAr): boolean {
  if (rules.nightStartMinute > rules.nightEndMinute) {
    return localMinute >= rules.nightStartMinute || localMinute < rules.nightEndMinute;
  }
  return localMinute >= rules.nightStartMinute && localMinute < rules.nightEndMinute;
}

function is100Window(dateKey: string, localMinute: number, rules: LaborRulesAr): boolean {
  if (rules.holidays.has(dateKey)) return true;
  const dow = getDayOfWeekFromDateKey(dateKey);
  if (dow === 0) return true; // domingo
  if (dow === 6 && localMinute >= rules.saturday100StartMinute) return true; // sábado desde 13:00
  return false;
}

function buildWorkSessions(
  records: LaborAttendanceRecord[],
  rules: LaborRulesAr
): { sessions: WorkSession[]; restViolations: RestViolation[]; userId: string } {
  const userId = records[0]?.user_id ?? "";
  // Las rechazadas por el encargado no suman; con alerta o pendientes sí.
  const sorted = records
    .filter((r) => r.verification_status !== "rejected")
    .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());

  const maxMs = rules.maxSessionHours * 60 * 60 * 1000;
  const sessions: WorkSession[] = [];
  const restViolations: RestViolation[] = [];

  let currentEntry: LaborAttendanceRecord | null = null;
  let currentPauseStartMs: number | null = null;
  let currentPauses: TimeInterval[] = [];
  let lastSessionExit: { at: string; ms: number; entryDateKey: string } | null = null;

  for (const record of sorted) {
    const recMs = new Date(record.recorded_at).getTime();
    if (!Number.isFinite(recMs)) continue;

    if (record.record_type === "entrada") {
      // Detect inter-shift rest violation (< 12h) between different shift days
      if (lastSessionExit) {
        const entryDateKey = toOrgDateKey(record.recorded_at, rules.timeZone);
        const restMinutes = Math.round((recMs - lastSessionExit.ms) / 60_000);
        if (
          entryDateKey !== lastSessionExit.entryDateKey &&
          restMinutes > 0 &&
          restMinutes < rules.minInterShiftRestMinutes
        ) {
          restViolations.push({
            userId,
            previousExitAt: lastSessionExit.at,
            nextEntryAt: record.recorded_at,
            restMinutes,
            requiredMinutes: rules.minInterShiftRestMinutes,
          });
        }
      }
      currentEntry = record;
      currentPauseStartMs = null;
      currentPauses = [];
    } else if (record.record_type === "pausa_inicio" && currentEntry && currentPauseStartMs === null) {
      currentPauseStartMs = recMs;
    } else if (record.record_type === "pausa_fin" && currentEntry && currentPauseStartMs !== null) {
      if (recMs > currentPauseStartMs) {
        currentPauses.push({ startMs: currentPauseStartMs, endMs: recMs });
      }
      currentPauseStartMs = null;
    } else if (record.record_type === "salida" && currentEntry) {
      const entryMs = new Date(currentEntry.recorded_at).getTime();
      const totalMs = recMs - entryMs;
      if (totalMs > 0 && totalMs <= maxMs) {
        if (currentPauseStartMs !== null && recMs > currentPauseStartMs) {
          currentPauses.push({ startMs: currentPauseStartMs, endMs: recMs });
        }

        const workedIntervals: TimeInterval[] = [];
        let cursor = entryMs;
        let pauseMinutes = 0;

        for (const pause of currentPauses.sort((a, b) => a.startMs - b.startMs)) {
          const pStart = Math.max(pause.startMs, cursor);
          const pEnd = Math.min(pause.endMs, recMs);
          if (pStart > cursor) {
            workedIntervals.push({ startMs: cursor, endMs: pStart });
          }
          if (pEnd > pStart) {
            pauseMinutes += Math.round((pEnd - pStart) / 60_000);
            cursor = pEnd;
          }
        }
        if (cursor < recMs) {
          workedIntervals.push({ startMs: cursor, endMs: recMs });
        }

        const entryDateKey = toOrgDateKey(currentEntry.recorded_at, rules.timeZone);
        sessions.push({
          entryAt: currentEntry.recorded_at,
          exitAt: record.recorded_at,
          dateKey: entryDateKey,
          workedIntervals,
          pauseMinutes,
        });
        lastSessionExit = { at: record.recorded_at, ms: recMs, entryDateKey };
      }
      currentEntry = null;
      currentPauseStartMs = null;
      currentPauses = [];
    }
  }

  return { sessions, restViolations, userId };
}

export function calculateEmployeeLaborSummary(
  records: LaborAttendanceRecord[],
  customRules?: Partial<LaborRulesAr>
): EmployeeLaborSummary {
  const rules: LaborRulesAr = {
    ...DEFAULT_LABOR_RULES_AR,
    ...customRules,
    activeDays: customRules?.activeDays ?? DEFAULT_LABOR_RULES_AR.activeDays,
    holidays: customRules?.holidays ?? DEFAULT_LABOR_RULES_AR.holidays,
  };

  if (records.length === 0) {
    return {
      userId: "",
      daysWorked: 0,
      workedMinutes: 0,
      pauseMinutes: 0,
      regularMinutes: 0,
      overtime50Minutes: 0,
      overtime100Minutes: 0,
      nightMinutes: 0,
      nightBonusMinutes: 0,
      restViolations: [],
      daily: [],
    };
  }

  const { sessions, restViolations, userId } = buildWorkSessions(records, rules);
  const dailyMap = new Map<string, DailyLaborBreakdown>();
  const weeklyRegularUsed = new Map<string, number>();

  const ensureDay = (dateKey: string): DailyLaborBreakdown => {
    let day = dailyMap.get(dateKey);
    if (!day) {
      const dow = getDayOfWeekFromDateKey(dateKey);
      day = {
        dateKey,
        firstEntryAt: null,
        lastExitAt: null,
        workedMinutes: 0,
        pauseMinutes: 0,
        regularMinutes: 0,
        overtime50Minutes: 0,
        overtime100Minutes: 0,
        nightMinutes: 0,
        nightBonusMinutes: 0,
        isHolidayOrSunday: dow === 0 || rules.holidays.has(dateKey),
      };
      dailyMap.set(dateKey, day);
    }
    return day;
  };

  for (const session of sessions) {
    const day = ensureDay(session.dateKey);
    if (!day.firstEntryAt || new Date(session.entryAt) < new Date(day.firstEntryAt)) {
      day.firstEntryAt = session.entryAt;
    }
    if (!day.lastExitAt || new Date(session.exitAt) > new Date(day.lastExitAt)) {
      day.lastExitAt = session.exitAt;
    }
    day.pauseMinutes += session.pauseMinutes;

    const weekKey = getIsoWeekKey(session.dateKey);

    for (const interval of session.workedIntervals) {
      // Iterate minute by minute for exact boundary classification (21:00, 06:00, 13:00 Sat, midnight)
      const startMinEpoch = Math.floor(interval.startMs / 60_000);
      const endMinEpoch = Math.floor(interval.endMs / 60_000);

      for (let mEpoch = startMinEpoch; mEpoch < endMinEpoch; mEpoch++) {
        const sampleMs = mEpoch * 60_000;
        const minuteDateKey = toOrgDateKey(new Date(sampleMs), rules.timeZone);
        const localMinute = getOrgTimeMinutes(new Date(sampleMs), rules.timeZone);
        const dow = getDayOfWeekFromDateKey(minuteDateKey);
        const inNight = isNightMinute(localMinute, rules);
        const in100 = is100Window(minuteDateKey, localMinute, rules);

        day.workedMinutes += 1;
        if (inNight) {
          day.nightMinutes += 1;
        }

        const weeklyUsed = weeklyRegularUsed.get(weekKey) ?? 0;
        const exceedsDaily = day.regularMinutes >= rules.maxDailyRegularMinutes;
        const exceedsWeekly = weeklyUsed >= rules.maxWeeklyRegularMinutes;
        const outsideActiveDays = !rules.activeDays.has(dow);

        if (in100 && (rules.forceWeekend100 || outsideActiveDays || exceedsDaily || exceedsWeekly)) {
          day.overtime100Minutes += 1;
        } else if (exceedsDaily || exceedsWeekly) {
          day.overtime50Minutes += 1;
        } else {
          day.regularMinutes += 1;
          weeklyRegularUsed.set(weekKey, weeklyUsed + 1);
        }
      }
    }
  }

  const daily = Array.from(dailyMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let workedMinutes = 0;
  let pauseMinutes = 0;
  let regularMinutes = 0;
  let overtime50Minutes = 0;
  let overtime100Minutes = 0;
  let nightMinutes = 0;
  let nightBonusMinutes = 0;

  for (const d of daily) {
    d.nightBonusMinutes = Math.round((d.nightMinutes / 60) * rules.nightBonusMinutesPerHour);
    workedMinutes += d.workedMinutes;
    pauseMinutes += d.pauseMinutes;
    regularMinutes += d.regularMinutes;
    overtime50Minutes += d.overtime50Minutes;
    overtime100Minutes += d.overtime100Minutes;
    nightMinutes += d.nightMinutes;
    nightBonusMinutes += d.nightBonusMinutes;
  }

  return {
    userId,
    daysWorked: daily.length,
    workedMinutes,
    pauseMinutes,
    regularMinutes,
    overtime50Minutes,
    overtime100Minutes,
    nightMinutes,
    nightBonusMinutes,
    restViolations,
    daily,
  };
}

export function formatMinutesToHours(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function minutesToDecimalHours(minutes: number): number {
  return Number((Math.max(0, minutes) / 60).toFixed(2));
}
