import { Badge } from "@/components/ui/badge";
import { isEntryOnTime, type ShiftSchedule } from "@/lib/attendanceTime";

export interface AttendanceRecord {
  id: string;
  user_id: string;
  record_type: string;
  recorded_at: string;
  location_id: string;
  profiles: {
    full_name: string;
    avatar_url: string | null;
  } | null;
  locations: {
    name: string;
    organization_id: string | null;
    organizations: {
      name: string;
    } | null;
  } | null;
}

export interface EmployeeStatus {
  id: string;
  user_id: string;
  name: string;
  avatar: string | null;
  entryTime: string | null;
  exitTime: string | null;
  status: "presente" | "tarde" | "finalizado" | "ausente";
  location: string;
}

export const getStatusBadge = (status: string) => {
  switch (status) {
    case "presente":
      return <Badge className="bg-success text-success-foreground hover:bg-success/80">Presente</Badge>;
    case "tarde":
      return <Badge className="bg-warning text-warning-foreground hover:bg-warning/80">Tarde</Badge>;
    case "finalizado":
      return <Badge variant="secondary">Finalizado</Badge>;
    case "ausente":
      return <Badge variant="outline">Ausente</Badge>;
    default:
      return <Badge variant="outline">Desconocido</Badge>;
  }
};

export const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

export const isLateForSchedule = (entryTime: string, schedule: ShiftSchedule): boolean => {
  return !isEntryOnTime(entryTime, schedule);
};

export const formatTime = (isoString: string): string => {
  return new Date(isoString).toLocaleTimeString("es-AR", {
      hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export type StatusFilter = "todos" | "presente" | "tarde" | "ausente" | "finalizado";

export const STATUS_CHART_COLORS: Record<string, string> = {
  presente: "hsl(var(--success))",
  tarde: "hsl(var(--warning))",
  ausente: "hsl(var(--muted-foreground))",
  finalizado: "hsl(var(--secondary))",
};

export const chartConfig = {
  presente: { label: "En Horario", color: "hsl(var(--success))" },
  tarde: { label: "Tarde", color: "hsl(var(--warning))" },
  ausente: { label: "Ausente", color: "hsl(var(--muted-foreground))" },
  finalizado: { label: "Finalizado", color: "hsl(var(--secondary))" },
};

export interface LocationOption {
  id: string;
  name: string;
}
