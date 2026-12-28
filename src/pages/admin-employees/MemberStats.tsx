import { Check, Clock } from "lucide-react";
import { StatTile } from "@/components/StatTile";

export function MemberStats({ activeMembers, pendingMembers }: { activeMembers: number; pendingMembers: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <StatTile label="Empleados Activos" value={activeMembers} icon={Check} tone="success" />
      <StatTile label="Invitaciones Pendientes" value={pendingMembers} icon={Clock} tone="warning" />
    </div>
  );
}
