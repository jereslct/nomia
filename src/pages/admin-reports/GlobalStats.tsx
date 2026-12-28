import { AlertTriangle, CheckCircle, Clock, Users } from "lucide-react";
import { StatTile } from "@/components/StatTile";

interface Props {
  globalStats: { totalEmployees: number; punctualityPct: number; avgHoursPerDay: string; totalLate: number };
}

export function GlobalStats({ globalStats }: Props) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatTile label="Empleados" value={globalStats.totalEmployees} icon={Users} tone="primary" />
      <StatTile label="Puntualidad" value={`${globalStats.punctualityPct}%`} icon={CheckCircle} tone="success" />
      <StatTile label="Prom. horas/día" value={`${globalStats.avgHoursPerDay}h`} icon={Clock} tone="accent" />
      <StatTile label="Tardanzas" value={globalStats.totalLate} icon={AlertTriangle} tone="warning" />
    </div>
  );
}
