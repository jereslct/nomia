import { ListSkeleton } from "@/components/ListSkeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Users, MapPin, Loader2, ClipboardPen } from "lucide-react";
import { getInitials, getStatusBadge, type EmployeeStatus, type StatusFilter } from "./shared";

interface Props {
  statusFilter: StatusFilter;
  setStatusFilter: (filter: StatusFilter) => void;
  isLoadingData: boolean;
  filteredEmployees: EmployeeStatus[];
  openManualDialog: (employee: EmployeeStatus) => void;
  totalCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  finishedCount: number;
}

export function LiveMonitor({ statusFilter, setStatusFilter, isLoadingData, filteredEmployees, openManualDialog, totalCount, presentCount, lateCount, absentCount, finishedCount }: Props) {
  return (
    <>
      {/* Live Status Table */}
      <Card className="glass-card">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Monitor en Vivo
                <span className="ml-2 w-2 h-2 rounded-full bg-success animate-pulse" />
              </CardTitle>
              <CardDescription>Estado actual de asistencia de empleados (actualización en tiempo real)</CardDescription>
            </div>
            <div className="overflow-x-auto -mx-2 px-2">
              <div role="group" aria-label="Filtrar por estado" className="inline-flex gap-1 rounded-md bg-muted p-1">
                {([
                  ["todos", "Todos", "Todos", totalCount],
                  ["presente", "Horario", "En Horario", presentCount],
                  ["tarde", "Tarde", "Tarde", lateCount],
                  ["ausente", "Ausent.", "Ausentes", absentCount],
                  ["finalizado", "Fin", "Fin", finishedCount],
                ] as const).map(([value, short, long, count]) => (
                  <Button key={value} type="button" size="sm" variant={statusFilter === value ? "default" : "ghost"} className="h-8 px-2 text-xs sm:px-3 sm:text-sm" aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)}>
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{long} ({count})</span>
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingData ? (
            <ListSkeleton />
          ) : filteredEmployees.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
              {statusFilter !== "todos" ? (
                <>
                  <p>No hay empleados con estado &quot;{statusFilter}&quot;</p>
                  <Button variant="link" className="mt-2" onClick={() => setStatusFilter("todos")}>
                    Ver todos los empleados
                  </Button>
                </>
              ) : (
                <>
                  <p>No hay registros de asistencia hoy</p>
                  <p className="text-sm">Los empleados aparecerán aquí cuando escaneen el código QR</p>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table className="table-cards">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">Empleado</TableHead>
                    <TableHead className="font-semibold">Entrada</TableHead>
                    <TableHead className="font-semibold hidden sm:table-cell">Salida</TableHead>
                    <TableHead className="font-semibold">Estado</TableHead>
                    <TableHead className="font-semibold hidden md:table-cell">Local</TableHead>
                    <TableHead className="font-semibold text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEmployees.map((employee) => (
                    <TableRow key={employee.id} className="hover:bg-muted/30">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="w-9 h-9">
                            <AvatarImage src={employee.avatar || undefined} />
                            <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                              {getInitials(employee.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{employee.name}</span>
                        </div>
                      </TableCell>
                      <TableCell data-label="Entrada" className="font-mono">
                        {employee.entryTime || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell data-label="Salida" className="font-mono hidden sm:table-cell">
                        {employee.exitTime || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell data-label="Estado">{getStatusBadge(employee.status)}</TableCell>
                      <TableCell data-label="Local" className="hidden md:table-cell">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <MapPin className="w-3.5 h-3.5" />
                          <span className="text-sm">{employee.location}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Registrar asistencia manualmente"
                          title="Registrar asistencia manualmente"
                          onClick={() => openManualDialog(employee)}
                        >
                          <ClipboardPen className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
