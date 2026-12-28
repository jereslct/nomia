import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Building2, CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { OrgInfo, PeriodType } from "./shared";
import { PERIOD_OPTIONS } from "./shared";
import { EmployeeCombobox } from "./EmployeeCombobox";

interface Props {
  period: PeriodType;
  setPeriod: (period: PeriodType) => void;
  customStart: Date | undefined;
  setCustomStart: (date: Date | undefined) => void;
  customEnd: Date | undefined;
  setCustomEnd: (date: Date | undefined) => void;
  organizations: OrgInfo[];
  orgFilter: string;
  setOrgFilter: (value: string) => void;
  uniqueEmployees: { id: string; name: string }[];
  employeeFilter: string;
  setEmployeeFilter: (value: string) => void;
}

export function ReportFilters({ period, setPeriod, customStart, setCustomStart, customEnd, setCustomEnd, organizations, orgFilter, setOrgFilter, uniqueEmployees, employeeFilter, setEmployeeFilter }: Props) {
  return (
    <>
              {/* Filters */}
              <Card className="glass-card">
                <CardContent className="p-4">
                  <div className="flex flex-wrap gap-4 items-end">
                    <div className="space-y-1.5 min-w-[160px]">
                      <label className="text-sm font-medium text-muted-foreground">Período</label>
                      <Select value={period} onValueChange={(v) => setPeriod(v as PeriodType)}>
                        <SelectTrigger aria-label="Período">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PERIOD_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {period === "custom" && (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-sm font-medium text-muted-foreground">Desde</label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn("w-[160px] justify-start text-left font-normal", !customStart && "text-muted-foreground")}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {customStart ? format(customStart, "dd/MM/yyyy") : <span>Elegir fecha</span>}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <CalendarPicker
                                mode="single"
                                selected={customStart}
                                onSelect={setCustomStart}
                                locale={es}
                                initialFocus
                                className="p-3 pointer-events-auto"
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-sm font-medium text-muted-foreground">Hasta</label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn("w-[160px] justify-start text-left font-normal", !customEnd && "text-muted-foreground")}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {customEnd ? format(customEnd, "dd/MM/yyyy") : <span>Elegir fecha</span>}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <CalendarPicker
                                mode="single"
                                selected={customEnd}
                                onSelect={setCustomEnd}
                                locale={es}
                                initialFocus
                                className="p-3 pointer-events-auto"
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </>
                    )}

                    {organizations.length > 1 && (
                      <div className="space-y-1.5 min-w-[180px]">
                        <label className="text-sm font-medium text-muted-foreground">Organización</label>
                        <Select value={orgFilter} onValueChange={setOrgFilter}>
                          <SelectTrigger aria-label="Organización">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">
                              <div className="flex items-center gap-2">
                                <Building2 className="w-3.5 h-3.5" />
                                Todas
                              </div>
                            </SelectItem>
                            {organizations.map((o) => (
                              <SelectItem key={o.id} value={o.id}>
                                <div className="flex items-center gap-2">
                                  <Building2 className="w-3.5 h-3.5" />
                                  {o.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

      {uniqueEmployees.length > 0 && (
                      <div className="space-y-1.5 min-w-[200px]">
                        <label className="text-sm font-medium text-muted-foreground">Empleado</label>
                        <EmployeeCombobox
                          employees={uniqueEmployees}
                          value={employeeFilter}
                          onValueChange={setEmployeeFilter}
                        />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
    </>
  );
}
