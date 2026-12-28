import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import type { EmployeeReport } from "./shared";
import type { Dispatch, SetStateAction } from "react";

interface Props {
  sortedEmployeeReports: EmployeeReport[];
  employeeReports: EmployeeReport[];
  paginatedReports: EmployeeReport[];
  tableSearch: string;
  setTableSearch: (value: string) => void;
  punctualityFilter: "all" | "high" | "medium" | "low";
  setPunctualityFilter: (value: "all" | "high" | "medium" | "low") => void;
  toggleSort: (key: keyof EmployeeReport) => void;
  tableTotalPages: number;
  tableCurrentPage: number;
  setTableCurrentPage: Dispatch<SetStateAction<number>>;
  TABLE_PAGE_SIZE: number;
}

export function EmployeeReportTable({ sortedEmployeeReports, employeeReports, paginatedReports, tableSearch, setTableSearch, punctualityFilter, setPunctualityFilter, toggleSort, tableTotalPages, tableCurrentPage, setTableCurrentPage, TABLE_PAGE_SIZE }: Props) {
  return (
    <>
      {/* Employee Table */}
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Reporte por empleado
          </CardTitle>
          <CardDescription>
            {sortedEmployeeReports.length} empleado(s) — Click en columnas para ordenar
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Table Filters */}
          <div className="flex flex-wrap gap-3 items-end">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Buscar empleado..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="min-w-[160px]">
              <Select value={punctualityFilter} onValueChange={(v) => setPunctualityFilter(v as typeof punctualityFilter)}>
                <SelectTrigger aria-label="Puntualidad">
                  <SelectValue placeholder="Puntualidad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="high">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-success" />
                      Alta (≥80%)
                    </span>
                  </SelectItem>
                  <SelectItem value="medium">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-warning" />
                      Media (50-79%)
                    </span>
                  </SelectItem>
                  <SelectItem value="low">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-destructive" />
                      Baja (&lt;50%)
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {sortedEmployeeReports.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>{employeeReports.length === 0 ? "No hay registros para el período seleccionado" : "Sin resultados para los filtros aplicados"}</p>
            </div>
          ) : (
            <div className="space-y-4">
            <div className="rounded-lg border border-border overflow-hidden">
              <Table className="table-cards">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("name")}>
                      <span className="flex items-center gap-1">
                        Empleado
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                    <TableHead className="font-semibold text-center cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("totalDays")}>
                      <span className="flex items-center gap-1 justify-center">
                        Días
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                    <TableHead className="font-semibold text-center cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("onTimeDays")}>
                      <span className="flex items-center gap-1 justify-center">
                        A tiempo
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                    <TableHead className="font-semibold text-center cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("lateDays")}>
                      <span className="flex items-center gap-1 justify-center">
                        Tarde
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                    <TableHead className="font-semibold text-center cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("punctualityPct")}>
                      <span className="flex items-center gap-1 justify-center">
                        Puntualidad
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                    <TableHead className="font-semibold text-right cursor-pointer hover:text-primary transition-colors" data-keep onClick={() => toggleSort("totalHours")}>
                      <span className="flex items-center gap-1 justify-end">
                        Horas
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />
                      </span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedReports.map((emp) => (
                    <TableRow key={emp.userId} className="hover:bg-muted/30">
                      <TableCell className="font-medium">{emp.name}</TableCell>
                      <TableCell data-label="Días" className="text-center">{emp.totalDays}</TableCell>
                      <TableCell data-label="A tiempo" className="text-center">
                        <Badge variant="outline" className="bg-success/10 text-success border-success/30">
                          {emp.onTimeDays}
                        </Badge>
                      </TableCell>
                      <TableCell data-label="Tarde" className="text-center">
                        {emp.lateDays > 0 ? (
                          <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">
                            {emp.lateDays}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </TableCell>
                      <TableCell data-label="Puntualidad" className="text-center">
                        <div className="flex items-center gap-2 justify-center">
                          <Progress aria-label={`Puntualidad de ${emp.name}`}
                            value={emp.punctualityPct}
                            className="h-2 w-16"
                          />
                          <span className="text-xs font-mono w-8">{emp.punctualityPct}%</span>
                        </div>
                      </TableCell>
                      <TableCell data-label="Horas" className="text-right font-mono">
                        {emp.totalHours}h {emp.totalMinutes}m
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {tableTotalPages > 1 && (
              <div className="flex items-center justify-between pt-4">
                <p className="text-sm text-muted-foreground">
                  {`Mostrando ${(tableCurrentPage - 1) * TABLE_PAGE_SIZE + 1}-${Math.min(tableCurrentPage * TABLE_PAGE_SIZE, sortedEmployeeReports.length)} de ${sortedEmployeeReports.length}`}
                </p>
                <div className="flex items-center gap-2">
                  <Button aria-label="Página anterior"
                    variant="outline"
                    size="sm"
                    onClick={() => setTableCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={tableCurrentPage === 1}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <span className="text-sm font-medium px-2">
                    {`${tableCurrentPage} / ${tableTotalPages}`}
                  </span>
                  <Button aria-label="Página siguiente"
                    variant="outline"
                    size="sm"
                    onClick={() => setTableCurrentPage((p) => Math.min(tableTotalPages, p + 1))}
                    disabled={tableCurrentPage === tableTotalPages}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
