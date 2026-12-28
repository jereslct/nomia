export interface AttendanceRecord {
  id: string;
  user_id: string;
  record_type: string;
  recorded_at: string;
  verification_status?: string;
  location_id: string;
}

export interface LocationInfo {
  id: string;
  name: string;
}

export interface ProfileInfo {
  user_id: string;
  full_name: string;
}

export interface OrgInfo {
  id: string;
  name: string;
}

export type PeriodType = "this_week" | "this_month" | "last_month" | "custom";

export interface EmployeeReport {
  userId: string;
  name: string;
  totalDays: number;
  onTimeDays: number;
  lateDays: number;
  totalHours: number;
  totalMinutes: number;
  punctualityPct: number;
}

export interface DailyData {
  date: string;
  label: string;
  entradas: number;
  aTiempo: number;
  tarde: number;
}

export const PERIOD_OPTIONS: { value: PeriodType; label: string }[] = [
  { value: "this_week", label: "Esta semana" },
  { value: "this_month", label: "Este mes" },
  { value: "last_month", label: "Mes anterior" },
  { value: "custom", label: "Rango personalizado" },
];

export const PIE_COLORS = ["hsl(var(--success))", "hsl(var(--warning))", "hsl(var(--muted))"];

export const chartConfig = {
  aTiempo: { label: "A tiempo", color: "hsl(var(--success))" },
  tarde: { label: "Tarde", color: "hsl(var(--warning))" },
};

export const getActiveOrgIds = (orgs: OrgInfo[], filter: string): string[] => {
  if (filter === "all") return orgs.map((o) => o.id);
  return [filter];
};

export interface EmployeeComboboxProps {
  employees: { id: string; name: string }[];
  value: string;
  onValueChange: (value: string) => void;
}
