import { Card, CardContent } from "@/components/ui/card";
import { Clock, Users, AlertTriangle, CheckCircle } from "lucide-react";

interface Props {
  globalStats: { totalEmployees: number; punctualityPct: number; avgHoursPerDay: string; totalLate: number };
}

export function GlobalStats({ globalStats }: Props) {
  return (
    <>
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{globalStats.totalEmployees}</p>
                <p className="text-xs text-muted-foreground">Empleados</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-success" />
              </div>
              <div>
                <p className="text-2xl font-bold">{globalStats.punctualityPct}%</p>
                <p className="text-xs text-muted-foreground">Puntualidad</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-bold">{globalStats.avgHoursPerDay}h</p>
                <p className="text-xs text-muted-foreground">Prom. horas/día</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-bold">{globalStats.totalLate}</p>
                <p className="text-xs text-muted-foreground">Tardanzas</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
