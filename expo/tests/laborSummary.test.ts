import { describe, expect, test } from "bun:test";
import { summarizeLaborLct } from "../lib/laborSummary";

// Miércoles 09/12/2026; las horas van en UTC (Argentina = UTC-3).
const rec = (record_type: string, hour: number, verification_status = "verified") => ({
  id: `${record_type}-${hour}`,
  user_id: "u",
  location_id: "l",
  record_type,
  recorded_at: `2026-12-09T${String(hour).padStart(2, "0")}:00:00Z`,
  verification_status,
});

describe("fichadas rechazadas", () => {
  test("un turno rechazado no suma horas", () => {
    const res = summarizeLaborLct([rec("entrada", 12, "rejected"), rec("salida", 16, "rejected")]);
    expect(res.totalHours).toBe(0);
  });

  test("con la entrada rechazada, la salida y las pausas sueltas no suman", () => {
    const res = summarizeLaborLct([
      rec("entrada", 12, "rejected"),
      rec("pausa_inicio", 13),
      rec("pausa_fin", 14),
      rec("salida", 16),
    ]);
    expect(res.totalHours).toBe(0);
  });

  test("una pausa rechazada no borra las horas anteriores del turno", () => {
    const res = summarizeLaborLct([
      rec("entrada", 12),
      rec("pausa_inicio", 13, "rejected"),
      rec("pausa_fin", 14),
      rec("salida", 16),
    ]);
    expect(res.totalHours).toBe(4);
  });

  test("con alerta, pendientes, aprobadas y sin estado siguen sumando", () => {
    for (const status of ["flagged", "pending", "approved", ""]) {
      const res = summarizeLaborLct([rec("entrada", 12, status), rec("salida", 16, status)]);
      expect(res.totalHours).toBe(4);
    }
  });
});
