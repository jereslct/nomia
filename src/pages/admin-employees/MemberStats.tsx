import { Check, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function MemberStats({ activeMembers, pendingMembers }: { activeMembers: number; pendingMembers: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card className="glass-card">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-success/20 flex items-center justify-center">
              <Check className="w-6 h-6 text-success" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Empleados Activos</p>
              <p className="text-2xl font-bold">{activeMembers}</p>
            </div>
          </div>
        </CardContent>
      </Card>
      <Card className="glass-card">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-warning/20 flex items-center justify-center">
              <Clock className="w-6 h-6 text-warning" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Invitaciones Pendientes</p>
              <p className="text-2xl font-bold">{pendingMembers}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
