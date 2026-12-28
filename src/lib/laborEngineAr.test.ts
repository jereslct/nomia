import { describe, expect, it } from "vitest";
import {
  DEFAULT_AR_HOLIDAYS,
  calculateEmployeeLaborSummary,
  formatMinutesToHours,
  minutesToDecimalHours,
  type LaborAttendanceRecord,
} from "./laborEngineAr";

const makePunch = (
  user_id: string,
  record_type: string,
  recorded_at: string
): LaborAttendanceRecord => ({ user_id, record_type, recorded_at });

describe("laborEngineAr (Ley 11.544 y LCT Argentina)", () => {
  it("computes a standard 8h weekday shift as regular hours with zero overtime", () => {
    // Lunes 2026-12-14 09:00 a 17:00 ART (12:00Z a 20:00Z)
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-14T12:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-14T20:00:00.000Z"),
    ]);

    expect(summary.daysWorked).toBe(1);
    expect(summary.regularMinutes).toBe(480);
    expect(summary.overtime50Minutes).toBe(0);
    expect(summary.overtime100Minutes).toBe(0);
    expect(summary.nightMinutes).toBe(0);
    expect(summary.restViolations).toHaveLength(0);
  });

  it("classifies 10h weekday shift as 8h regular + 2h overtime 50%", () => {
    // Martes 2026-12-15 09:00 a 19:00 ART (12:00Z a 22:00Z)
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-15T12:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-15T22:00:00.000Z"),
    ]);

    expect(summary.regularMinutes).toBe(480);
    expect(summary.overtime50Minutes).toBe(120);
    expect(summary.overtime100Minutes).toBe(0);
  });

  it("splits Saturday shift across 13:00 ART into regular (<13h) and overtime 100% (>=13h)", () => {
    // Sábado 2026-12-19 09:00 a 17:00 ART (12:00Z a 20:00Z)
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-19T12:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-19T20:00:00.000Z"),
    ]);

    expect(summary.regularMinutes).toBe(240); // 09:00–13:00 ART
    expect(summary.overtime100Minutes).toBe(240); // 13:00–17:00 ART
    expect(summary.overtime50Minutes).toBe(0);
  });

  it("allows disabling forceWeekend100 for businesses with weekend regular schedules", () => {
    // Domingo 2026-12-20 09:00 a 17:00 ART dentro del turno activo
    const summary = calculateEmployeeLaborSummary(
      [
        makePunch("u1", "entrada", "2026-12-20T12:00:00.000Z"),
        makePunch("u1", "salida", "2026-12-20T20:00:00.000Z"),
      ],
      { forceWeekend100: false, activeDays: new Set([0, 1, 2, 3, 4, 5, 6]) }
    );

    expect(summary.regularMinutes).toBe(480);
    expect(summary.overtime100Minutes).toBe(0);
  });

  it("classifies work on an Argentine national holiday (2026-12-25) as overtime 100%", () => {
    expect(DEFAULT_AR_HOLIDAYS.has("2026-12-25")).toBe(true);
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-25T13:00:00.000Z"), // 10:00 ART
      makePunch("u1", "salida", "2026-12-25T19:00:00.000Z"), // 16:00 ART
    ]);

    expect(summary.workedMinutes).toBe(360);
    expect(summary.overtime100Minutes).toBe(360);
    expect(summary.regularMinutes).toBe(0);
  });

  it("applies the 48h weekly cap on weekdays + Saturday morning", () => {
    const records: LaborAttendanceRecord[] = [];
    // Lun a Vie: 8h/día (40h = 2400 min), Sáb: 09:00 a 13:00 (4h) -> 44h regular
    // Con 10h Lun-Vie serían 8h reg + 2h 50% por día; probemos 6 días x 8h con 9h en Lun-Vie -> 48h reg máx
    for (let day = 14; day <= 18; day++) {
      // 09:00 a 18:00 ART = 9h -> 8h regular + 1h 50%
      records.push(makePunch("u1", "entrada", `2026-12-${day}T12:00:00.000Z`));
      records.push(makePunch("u1", "salida", `2026-12-${day}T21:00:00.000Z`));
    }
    const summary = calculateEmployeeLaborSummary(records, { maxWeeklyRegularMinutes: 2000 });
    expect(summary.regularMinutes).toBe(2000);
    expect(summary.overtime50Minutes).toBe(2700 - 2000);
  });

  it("deducts split-shift pause interval without generating a false rest violation", () => {
    // 09:00 entrada, 13:00 pausa_inicio, 16:00 pausa_fin, 20:00 salida ART
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-14T12:00:00.000Z"),
      makePunch("u1", "pausa_inicio", "2026-12-14T16:00:00.000Z"),
      makePunch("u1", "pausa_fin", "2026-12-14T19:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-14T23:00:00.000Z"),
    ]);

    expect(summary.pauseMinutes).toBe(180);
    expect(summary.workedMinutes).toBe(480);
    expect(summary.regularMinutes).toBe(480);
    expect(summary.overtime50Minutes).toBe(0);
    expect(summary.restViolations).toHaveLength(0);
  });

  it("calculates night minutes (21:00 to 06:00 ART) and Art. 200 LCT bonus", () => {
    // 20:00 ART (23:00Z) a 02:00 ART (05:00Z) -> 6h totales, 5h (300m) nocturnas (21:00–02:00)
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-14T23:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-15T05:00:00.000Z"),
    ]);

    expect(summary.workedMinutes).toBe(360);
    expect(summary.nightMinutes).toBe(300);
    expect(summary.nightBonusMinutes).toBe(40); // 5h * 8 min
  });

  it("detects inter-shift rest violation (<12h) between consecutive work days", () => {
    // Sale lunes 23:30 ART (2026-12-15T02:30Z), entra martes 08:00 ART (2026-12-15T11:00Z) -> 8h30m (510 min)
    const summary = calculateEmployeeLaborSummary([
      makePunch("u1", "entrada", "2026-12-14T19:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-15T02:30:00.000Z"),
      makePunch("u1", "entrada", "2026-12-15T11:00:00.000Z"),
      makePunch("u1", "salida", "2026-12-15T19:00:00.000Z"),
    ]);

    expect(summary.restViolations).toHaveLength(1);
    expect(summary.restViolations[0].restMinutes).toBe(510);
    expect(summary.restViolations[0].requiredMinutes).toBe(720);
  });

  it("formats minutes cleanly for UI and Bejerman decimal hours", () => {
    expect(formatMinutesToHours(515)).toBe("8h 35m");
    expect(minutesToDecimalHours(90)).toBe(1.5);
  });
});

describe("fichadas rechazadas", () => {
  const rec = (record_type: string, hour: number, verification_status = "verified") => ({
    user_id: "u",
    record_type,
    recorded_at: `2026-12-09T${String(hour).padStart(2, "0")}:00:00Z`,
    verification_status,
  });
  const worked = (records: ReturnType<typeof rec>[]) => calculateEmployeeLaborSummary(records).workedMinutes;

  it("un turno rechazado no suma horas ni días", () => {
    const summary = calculateEmployeeLaborSummary([rec("entrada", 12, "rejected"), rec("salida", 16, "rejected")]);
    expect(summary.workedMinutes).toBe(0);
    expect(summary.daysWorked).toBe(0);
  });

  it("con la entrada rechazada, la salida y las pausas sueltas no suman", () => {
    expect(worked([rec("entrada", 12, "rejected"), rec("pausa_inicio", 13), rec("pausa_fin", 14), rec("salida", 16)])).toBe(0);
  });

  it("una pausa rechazada no descuenta ni borra horas", () => {
    expect(worked([rec("entrada", 12), rec("pausa_inicio", 13, "rejected"), rec("pausa_fin", 14), rec("salida", 16)])).toBe(240);
  });

  it("con alerta, pendientes y aprobadas siguen sumando", () => {
    for (const status of ["flagged", "pending", "approved"]) {
      expect(worked([rec("entrada", 12, status), rec("salida", 16, status)])).toBe(240);
    }
  });
});
