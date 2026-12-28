import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { MonthStats } from "./MonthStats";

const at = (hour: number) => {
  const d = new Date();
  d.setDate(1);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const rec = (user_id: string, record_type: string, hour: number, verification_status = "verified") => ({
  id: `${user_id}-${record_type}-${hour}`,
  user_id,
  record_type,
  recorded_at: at(hour),
  location_id: "l",
  verification_status,
});

describe("MonthStats", () => {
  it("no suma las horas de fichadas rechazadas, tampoco al mezclar empleados", () => {
    render(
      <MemoryRouter>
        <MonthStats
          isAdmin
          scheduleConfig={{ entryHour: 9, entryMinute: 0, exitHour: 18, exitMinute: 0, entryToleranceMinutes: 10, exitToleranceMinutes: 10 }}
          attendanceHistory={[
            rec("a", "entrada", 8, "rejected"),
            rec("a", "salida", 12),
            rec("b", "entrada", 9),
            rec("b", "salida", 11),
          ] as never}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("2h 0m")).toBeTruthy();
  });
});
