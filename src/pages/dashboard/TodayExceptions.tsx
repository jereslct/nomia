import { Link } from "react-router-dom";
import { CheckCircle, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ErrorState";
import { ListSkeleton } from "@/components/ListSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { toOrgDateKey, type ShiftSchedule } from "@/lib/attendanceTime";
import { ROUTES } from "@/lib/routes";
import { formatTime, isOnTime, type AttendanceRecord } from "./shared";

interface Props {
  records: AttendanceRecord[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  scheduleConfig: ShiftSchedule;
}

/** Lo primero que ve el encargado: quien llego tarde hoy, con lo que el panel ya cargo. */
export function TodayExceptions({ records, loading, failed, onRetry, scheduleConfig }: Props) {
  const today = toOrgDateKey(new Date());
  // La lista viene de la mas nueva a la mas vieja: la ultima que se guarda es la primera entrada del dia.
  const firstEntry = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.record_type === "entrada" && r.user_id && toOrgDateKey(r.recorded_at) === today) firstEntry.set(r.user_id, r);
  }
  const late = [...firstEntry.values()].filter((r) => !isOnTime(r.recorded_at, scheduleConfig)).reverse();

  return (
    <Card aria-label="Para revisar hoy" role="region">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-lg">Para revisar hoy</CardTitle>
          <CardDescription>Llegadas tarde según el horario general</CardDescription>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.ADMIN}>
            Ver ausentes en vivo
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <ListSkeleton rows={2} />
        ) : failed ? (
          <ErrorState message="No se pudo cargar la asistencia de hoy." onRetry={onRetry} />
        ) : late.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle className="h-4 w-4 text-success" aria-hidden />
            Sin llegadas tarde registradas hoy.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {late.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span className="truncate font-medium">{r.profiles?.full_name || "Sin nombre"}</span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="font-mono text-sm tabular-nums">{formatTime(r.recorded_at)}</span>
                  <StatusBadge tone="late">Tarde</StatusBadge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
