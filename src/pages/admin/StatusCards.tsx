import { Clock, LogOut, UserX, Users } from "lucide-react";
import { StatTile } from "@/components/StatTile";
import type { StatusFilter } from "./shared";

interface Props {
  statusFilter: StatusFilter;
  setStatusFilter: (filter: StatusFilter) => void;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  finishedCount: number;
}

export function StatusCards({ statusFilter, setStatusFilter, presentCount, lateCount, absentCount, finishedCount }: Props) {
  const tiles = [
    { value: "presente", label: "En Horario", count: presentCount, icon: Users, tone: "success" },
    { value: "tarde", label: "Tarde", count: lateCount, icon: Clock, tone: "warning" },
    { value: "ausente", label: "Ausentes", count: absentCount, icon: UserX, tone: "danger" },
    { value: "finalizado", label: "Finalizados", count: finishedCount, icon: LogOut, tone: "neutral" },
  ] as const;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {tiles.map((t) => (
        <StatTile key={t.value} label={t.label} value={t.count} icon={t.icon} tone={t.tone}
          pressed={statusFilter === t.value}
          onClick={() => setStatusFilter(statusFilter === t.value ? "todos" : t.value)} />
      ))}
    </div>
  );
}
