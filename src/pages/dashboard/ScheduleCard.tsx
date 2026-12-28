import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, Settings, CheckCircle, Loader2, AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { type ShiftSchedule } from "@/lib/attendanceTime";
import type { useWorkShifts } from "@/hooks/useWorkShifts";
import { formatTime, isEarlyExit, isOnTime, type AttendanceRecord } from "./shared";

type WorkShift = ReturnType<typeof useWorkShifts>["shifts"][number];

interface Props {
  isAdmin: boolean;
  shifts: WorkShift[];
  shiftsLoading: boolean;
  scheduleFormatted: { entry: string; exit: string };
  scheduleConfig: ShiftSchedule;
  todayEntrada: AttendanceRecord | undefined;
  todaySalida: AttendanceRecord | undefined;
  entryCountToday: number;
  exitCountToday: number;
}

export function ScheduleCard({ isAdmin, shifts, shiftsLoading, scheduleFormatted, scheduleConfig, todayEntrada, todaySalida, entryCountToday, exitCountToday }: Props) {
  return (
    <>
      {/* Schedule / Today Status */}
      <Card className="glass-card">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-lg">
                {isAdmin ? "Turnos y Horarios" : "Estado de Hoy"}
              </CardTitle>
              {isAdmin ? (
                <CardDescription className="text-xs">
                  {shifts.length === 0
                    ? "Sin turnos configurados"
                    : `${shifts.length} turno${shifts.length > 1 ? "s" : ""} configurado${shifts.length > 1 ? "s" : ""}`}
                </CardDescription>
              ) : (
                <CardDescription className="text-xs">
                  Horario: {scheduleFormatted.entry} - {scheduleFormatted.exit}
                </CardDescription>
              )}
            </div>
            {isAdmin && (
              <Link to={ROUTES.ADMIN_TURNOS}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2"
                >
                  <Settings className="w-4 h-4 mr-2" />
                  Gestionar
                </Button>
              </Link>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isAdmin ? (
            <>
              {shiftsLoading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : shifts.length === 0 ? (
                <div className="text-center py-4">
                  <Clock className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground mb-3">
                    No hay turnos configurados
                  </p>
                  <Link to={ROUTES.ADMIN_TURNOS}>
                    <Button variant="outline" size="sm">Crear Turno</Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {shifts.slice(0, 3).map(shift => (
                    <div key={shift.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/50">
                      <div className="flex items-center gap-3 min-w-0">
                        <Clock className="w-5 h-5 text-primary shrink-0" />
                        <div className="min-w-0">
                          <span className="font-medium text-sm block truncate">{shift.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {(() => {
                              const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
                              return shift.active_days.map(d => dayNames[d]).join(", ");
                            })()}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold text-foreground shrink-0 ml-2">
                        {shift.start_time.slice(0, 5)} - {shift.end_time.slice(0, 5)}
                      </span>
                    </div>
                  ))}
                  {shifts.length > 3 && (
                    <Link to={ROUTES.ADMIN_TURNOS} className="block">
                      <p className="text-xs text-primary text-center hover:underline">
                        +{shifts.length - 3} turno{shifts.length - 3 > 1 ? "s" : ""} más
                      </p>
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {(() => {
                const entryOnTime =
                  todayEntrada && isOnTime(todayEntrada.recorded_at, scheduleConfig);
                const entryLate = todayEntrada && !entryOnTime;

                return (
                  <div
                    className={`flex items-center justify-between p-3 rounded-xl ${
                      todayEntrada ? (entryLate ? "bg-warning/10" : "bg-success/10") : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {todayEntrada ? (
                        entryLate ? (
                          <AlertCircle className="w-5 h-5 text-warning" />
                        ) : (
                          <CheckCircle className="w-5 h-5 text-success" />
                        )
                      ) : (
                        <Clock className="w-5 h-5 text-muted-foreground" />
                      )}
                      <div>
                        <span className={todayEntrada ? "font-medium" : "text-muted-foreground"}>
                          Entrada{entryCountToday > 1 ? ` x${entryCountToday}` : ""}
                        </span>
                        {entryLate && <p className="text-xs text-warning">Llegó tarde</p>}
                        {entryOnTime && <p className="text-xs text-success">A tiempo</p>}
                      </div>
                    </div>
                    <span
                      className={`font-mono ${
                        todayEntrada ? (entryLate ? "text-warning" : "text-success") : "text-muted-foreground"
                      }`}
                    >
                      {todayEntrada ? formatTime(todayEntrada.recorded_at) : "Pendiente"}
                    </span>
                  </div>
                );
              })()}

              {(() => {
                const exitEarly =
                  todaySalida && isEarlyExit(todaySalida.recorded_at, scheduleConfig);

                return (
                  <div
                    className={`flex items-center justify-between p-3 rounded-xl ${
                      todaySalida ? (exitEarly ? "bg-warning/10" : "bg-success/10") : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {todaySalida ? (
                        exitEarly ? (
                          <AlertCircle className="w-5 h-5 text-warning" />
                        ) : (
                          <CheckCircle className="w-5 h-5 text-success" />
                        )
                      ) : (
                        <Clock className="w-5 h-5 text-muted-foreground" />
                      )}
                      <div>
                        <span className={todaySalida ? "font-medium" : "text-muted-foreground"}>
                          Salida{exitCountToday > 1 ? ` x${exitCountToday}` : ""}
                        </span>
                        {exitEarly && <p className="text-xs text-warning">Salió temprano</p>}
                        {todaySalida && !exitEarly && <p className="text-xs text-success">Completo</p>}
                      </div>
                    </div>
                    <span
                      className={`font-mono ${
                        todaySalida ? (exitEarly ? "text-warning" : "text-success") : "text-muted-foreground"
                      }`}
                    >
                      {todaySalida ? formatTime(todaySalida.recorded_at) : "Pendiente"}
                    </span>
                  </div>
                );
              })()}
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
