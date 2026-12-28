import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  getOrgDayBoundsUtc,
  getOrgMonthBoundsUtc,
  isEntryOnTime,
  isExitEarly,
  pairAttendanceSessions,
  parseWorkShiftToSchedule,
  resolveEmployeeSchedule,
  toOrgDateKey,
  type ShiftSchedule,
} from "./attendanceTime";

describe("attendanceTime (America/Argentina/Buenos_Aires)", () => {
  it("keeps a 22:30 ART punch on the same Argentine calendar day instead of UTC next day", () => {
    expect(toOrgDateKey("2026-12-28T01:30:00.000Z", DEFAULT_TIMEZONE)).toBe("2026-12-27");
  });

  it("computes exact UTC bounds for an Argentine calendar day", () => {
    const bounds = getOrgDayBoundsUtc(new Date("2026-12-27T15:00:00.000Z"), DEFAULT_TIMEZONE);
    expect(bounds.dateKey).toBe("2026-12-27");
    expect(bounds.startUtcIso).toBe("2026-12-27T03:00:00.000Z");
    expect(bounds.endUtcIso).toBe("2026-12-28T02:59:59.999Z");
    expect(bounds.lookbackUtcIso).toBe("2026-12-26T11:00:00.000Z");
  });

  it("computes exact UTC bounds for December 2026 in Argentina", () => {
    const bounds = getOrgMonthBoundsUtc(new Date(2026, 11, 15), DEFAULT_TIMEZONE);
    expect(bounds.startUtcIso).toBe("2026-12-01T03:00:00.000Z");
    expect(bounds.endUtcIso).toBe("2027-01-01T02:59:59.999Z");
  });

  it("pairs a shift that exits after 21:00 ART (crossing 00:00 UTC)", () => {
    const { pairs, openEntry } = pairAttendanceSessions([
      { record_type: "entrada", recorded_at: "2026-12-27T20:00:00.000Z" }, // 17:00 ART
      { record_type: "salida", recorded_at: "2026-12-28T01:30:00.000Z" }, // 22:30 ART
    ]);

    expect(openEntry).toBeNull();
    expect(pairs).toHaveLength(1);
    expect(pairs[0].durationMinutes).toBe(330);
  });

  it("pairs an overnight shift across Argentine midnight", () => {
    const { pairs, openEntry } = pairAttendanceSessions([
      { record_type: "entrada", recorded_at: "2026-12-28T01:00:00.000Z" }, // 22:00 ART (27/12)
      { record_type: "salida", recorded_at: "2026-12-28T05:00:00.000Z" }, // 02:00 ART (28/12)
    ]);

    expect(openEntry).toBeNull();
    expect(pairs).toHaveLength(1);
    expect(pairs[0].durationMinutes).toBe(240);
  });

  it("returns openEntry inside 16h window and drops stale forgotten entries past 16h", () => {
    const entryIso = "2026-12-27T23:00:00.000Z";
    const withinWindow = pairAttendanceSessions(
      [{ record_type: "entrada", recorded_at: entryIso }],
      16,
      new Date("2026-12-28T05:00:00.000Z").getTime()
    );
    expect(withinWindow.openEntry?.recorded_at).toBe(entryIso);

    const stale = pairAttendanceSessions(
      [{ record_type: "entrada", recorded_at: entryIso }],
      16,
      new Date("2026-12-29T05:00:00.000Z").getTime() // 30h later
    );
    expect(stale.openEntry).toBeNull();
  });

  it("evaluates punctuality using the employee's assigned shift instead of org default", () => {
    const defaultSchedule: ShiftSchedule = parseWorkShiftToSchedule({
      start_time: "09:00:00",
      end_time: "18:00:00",
      entry_grace_minutes: 15,
      exit_grace_minutes: 60,
    });
    const afternoonShift: ShiftSchedule = parseWorkShiftToSchedule({
      start_time: "14:00:00",
      end_time: "22:00:00",
      entry_grace_minutes: 15,
      exit_grace_minutes: 60,
    });

    const assigned = new Map<string, ShiftSchedule>([["emp-afternoon", afternoonShift]]);
    const punchAt1410Art = "2026-12-27T17:10:00.000Z"; // 14:10 ART

    const resolved = resolveEmployeeSchedule("emp-afternoon", assigned, defaultSchedule);
    expect(isEntryOnTime(punchAt1410Art, resolved, DEFAULT_TIMEZONE)).toBe(true);
    expect(isEntryOnTime(punchAt1410Art, defaultSchedule, DEFAULT_TIMEZONE)).toBe(false);

    const fallback = resolveEmployeeSchedule("emp-default", assigned, defaultSchedule);
    expect(fallback).toEqual(defaultSchedule);
  });

  it("marks late arrival after midnight on a night shift", () => {
    const nightShift = parseWorkShiftToSchedule({
      start_time: "22:00:00",
      end_time: "06:00:00",
      entry_grace_minutes: 10,
      exit_grace_minutes: 60,
    });

    expect(isEntryOnTime("2026-12-28T01:05:00.000Z", nightShift, DEFAULT_TIMEZONE)).toBe(true); // 22:05 ART
    expect(isEntryOnTime("2026-12-28T03:05:00.000Z", nightShift, DEFAULT_TIMEZONE)).toBe(false); // 00:05 ART next day
  });

  it("checks early exits for both day and overnight shifts", () => {
    const dayShift = parseWorkShiftToSchedule({
      start_time: "09:00:00",
      end_time: "18:00:00",
      entry_grace_minutes: 15,
      exit_grace_minutes: 60,
    });
    expect(isExitEarly("2026-12-27T20:30:00.000Z", dayShift, DEFAULT_TIMEZONE)).toBe(true); // 17:30 ART
    expect(isExitEarly("2026-12-27T21:15:00.000Z", dayShift, DEFAULT_TIMEZONE)).toBe(false); // 18:15 ART

    const nightShift = parseWorkShiftToSchedule({
      start_time: "22:00:00",
      end_time: "06:00:00",
      entry_grace_minutes: 10,
      exit_grace_minutes: 60,
    });
    expect(isExitEarly("2026-12-28T02:30:00.000Z", nightShift, DEFAULT_TIMEZONE)).toBe(true); // 23:30 ART
    expect(isExitEarly("2026-12-28T08:00:00.000Z", nightShift, DEFAULT_TIMEZONE)).toBe(true); // 05:00 ART
    expect(isExitEarly("2026-12-28T09:10:00.000Z", nightShift, DEFAULT_TIMEZONE)).toBe(false); // 06:10 ART
  });
});

describe("pairAttendanceSessions y fichadas rechazadas", () => {
  const rec = (record_type: string, hour: number, verification_status?: string) => ({
    record_type,
    recorded_at: `2026-12-09T${String(hour).padStart(2, "0")}:00:00Z`,
    verification_status,
  });

  it("no forma sesiones con fichadas rechazadas", () => {
    expect(pairAttendanceSessions([rec("entrada", 12, "rejected"), rec("salida", 16)]).pairs).toHaveLength(0);
    expect(pairAttendanceSessions([rec("entrada", 12), rec("salida", 16, "rejected")]).pairs).toHaveLength(0);
  });

  it("una salida rechazada no reemplaza a la válida posterior", () => {
    const { pairs } = pairAttendanceSessions([rec("entrada", 12), rec("salida", 13, "rejected"), rec("salida", 16, "flagged")]);
    expect(pairs.map((p) => p.durationMinutes)).toEqual([240]);
  });
});
