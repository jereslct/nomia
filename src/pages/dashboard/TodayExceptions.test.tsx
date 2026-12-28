import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TodayExceptions } from "./TodayExceptions";

const schedule = { entryHour: 9, entryMinute: 0, exitHour: 18, exitMinute: 0, entryToleranceMinutes: 10, exitToleranceMinutes: 10 };
const entry = (id: string, user: string, name: string, at: string) => ({
  id, user_id: user, record_type: "entrada", recorded_at: at, location_id: "l1", profiles: { full_name: name },
});
const show = (props: Partial<Parameters<typeof TodayExceptions>[0]>) =>
  render(
    <MemoryRouter>
      <TodayExceptions records={[]} loading={false} failed={false} onRetry={() => {}} scheduleConfig={schedule} {...props} />
    </MemoryRouter>,
  );

describe("TodayExceptions", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-28T15:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });

  it("lista solo a quien llegó tarde en su primera entrada de hoy", () => {
    show({ records: [
      entry("3", "u1", "Ana", "2026-12-28T14:00:00Z"), // vuelve a entrar al mediodia
      entry("2", "u2", "Bruno", "2026-12-28T12:40:00Z"),
      entry("1", "u1", "Ana", "2026-12-28T11:55:00Z"),
      entry("0", "u3", "Carla", "2026-12-27T13:00:00Z"), // ayer
    ] });
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Bruno09:40Tarde"]);
  });

  it("con error no afirma que está todo bien", () => {
    show({ failed: true });
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
    expect(screen.queryByText(/Sin llegadas tarde/)).toBeNull();
  });
});
