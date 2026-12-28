import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart3, Calendar, FileSpreadsheet, FileText, TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell } from "recharts";
import { formatMinutesToHours } from "@/lib/laborEngineAr";
import { type NamedLaborSummary } from "@/lib/laborDocumentGenerators";
import { Copy, Printer, Scale } from "lucide-react";
import type { DailyData } from "./shared";
import { chartConfig, PIE_COLORS } from "./shared";

interface Props {
  dailyChartData: DailyData[];
  pieData: { name: string; value: number }[];
  globalStats: { totalOnTime: number; totalLate: number; punctualityPct: number };
  lctSummaries: NamedLaborSummary[];
  lctTotals: { regular: number; ot50: number; ot100: number; night: number; restAlerts: number };
  handleExportBejerman: () => void;
  handlePrintMonthlyPdf: () => void;
  handlePrintCircular: () => void;
  handleCopyWhatsAppKit: () => void;
}

export function ReportTabs({ dailyChartData, pieData, globalStats, lctSummaries, lctTotals, handleExportBejerman, handlePrintMonthlyPdf, handlePrintCircular, handleCopyWhatsAppKit }: Props) {
  return (
    <>
      {/* Charts */}
      <Tabs defaultValue="daily" className="space-y-4">
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="daily">
            <BarChart3 className="w-4 h-4 mr-2" />
            Asistencia diaria
          </TabsTrigger>
          <TabsTrigger value="punctuality">
            <TrendingUp className="w-4 h-4 mr-2" />
            Puntualidad
          </TabsTrigger>
          <TabsTrigger value="lct">
            <Scale className="w-4 h-4 mr-2" />
            Liquidación LCT
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily">
          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                Entradas por día
              </CardTitle>
              <CardDescription>Registros de entrada a tiempo vs. tarde</CardDescription>
            </CardHeader>
            <CardContent>
              {dailyChartData.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No hay datos para el período seleccionado</p>
                </div>
              ) : (
                <ChartContainer config={chartConfig} className="h-[300px] w-full">
                  <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                    <XAxis dataKey="label" className="text-xs" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="aTiempo" stackId="a" fill="var(--color-aTiempo)" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="tarde" stackId="a" fill="var(--color-tarde)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="punctuality">
          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-primary" />
                Distribución de puntualidad
              </CardTitle>
              <CardDescription>Porcentaje de llegadas a tiempo vs. tarde</CardDescription>
            </CardHeader>
            <CardContent>
              {pieData.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <TrendingUp className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No hay datos para el período seleccionado</p>
                </div>
              ) : (
                <div className="flex flex-col md:flex-row items-center gap-8">
                  <ChartContainer config={chartConfig} className="h-[250px] w-full max-w-[300px]">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        dataKey="value"
                        strokeWidth={2}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} aria-label={`${entry.name}: ${entry.value}`} />
                        ))}
                      </Pie>
                      <ChartTooltip content={<ChartTooltipContent />} />
                    </PieChart>
                  </ChartContainer>
                  <div className="space-y-4 flex-1 w-full">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-sm" style={{ background: PIE_COLORS[0] }} />
                          <span>A tiempo</span>
                        </div>
                        <span className="font-mono font-semibold">{globalStats.totalOnTime}</span>
                      </div>
                      <Progress aria-label="Llegadas a tiempo" value={globalStats.punctualityPct} className="h-2" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-sm" style={{ background: PIE_COLORS[1] }} />
                          <span>Tarde</span>
                        </div>
                        <span className="font-mono font-semibold">{globalStats.totalLate}</span>
                      </div>
                      <Progress aria-label="Llegadas tarde" value={100 - globalStats.punctualityPct} className="h-2 [&>div]:bg-warning" />
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="lct">
          <Card className="glass-card">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Scale className="w-5 h-5 text-primary" />
                  Pre-liquidación Laboral Argentina (Ley 11.544 y LCT)
                </CardTitle>
                <CardDescription>
                  Cálculo automático de normales (8h/48h), extras 50%, extras 100% (sáb post-13h/dom/feriados AR), nocturnas y descanso 12h
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={handleExportBejerman} disabled={lctSummaries.length === 0}>
                  <FileSpreadsheet className="w-4 h-4 mr-1.5" />
                  Excel Bejerman
                </Button>
                <Button variant="outline" size="sm" onClick={handlePrintMonthlyPdf} disabled={lctSummaries.length === 0}>
                  <Printer className="w-4 h-4 mr-1.5" />
                  PDF firmable
                </Button>
                <Button variant="outline" size="sm" onClick={handlePrintCircular}>
                  <FileText className="w-4 h-4 mr-1.5" />
                  Circular Art. 71
                </Button>
                <Button variant="outline" size="sm" onClick={handleCopyWhatsAppKit}>
                  <Copy className="w-4 h-4 mr-1.5" />
                  Kit WhatsApp
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-muted/50">
                  <p className="text-xs text-muted-foreground">Normales</p>
                  <p className="font-mono font-bold">{formatMinutesToHours(lctTotals.regular)}</p>
                </div>
                <div className="p-3 rounded-xl bg-warning/10">
                  <p className="text-xs text-muted-foreground">Extras 50%</p>
                  <p className="font-mono font-bold text-warning">{formatMinutesToHours(lctTotals.ot50)}</p>
                </div>
                <div className="p-3 rounded-xl bg-primary/10">
                  <p className="text-xs text-muted-foreground">Extras 100%</p>
                  <p className="font-mono font-bold text-primary">{formatMinutesToHours(lctTotals.ot100)}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/50">
                  <p className="text-xs text-muted-foreground">Nocturnas</p>
                  <p className="font-mono font-bold">{formatMinutesToHours(lctTotals.night)}</p>
                </div>
                <div className={`p-3 rounded-xl ${lctTotals.restAlerts > 0 ? "bg-destructive/10" : "bg-success/10"}`}>
                  <p className="text-xs text-muted-foreground">Alertas &lt;12h</p>
                  <p className={`font-mono font-bold ${lctTotals.restAlerts > 0 ? "text-destructive" : "text-success"}`}>
                    {lctTotals.restAlerts}
                  </p>
                </div>
              </div>

              {lctSummaries.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No hay registros cerrados en este período para liquidar.
                </p>
              ) : (
                <div className="rounded-lg border border-border overflow-x-auto">
                  <Table className="table-cards">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>Empleado</TableHead>
                        <TableHead className="text-right">Normales</TableHead>
                        <TableHead className="text-right">Extras 50%</TableHead>
                        <TableHead className="text-right">Extras 100%</TableHead>
                        <TableHead className="text-right">Nocturnas</TableHead>
                        <TableHead className="text-center">Descanso &lt;12h</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lctSummaries.map((item) => (
                        <TableRow key={item.summary.userId}>
                          <TableCell className="font-medium">{item.fullName}</TableCell>
                          <TableCell data-label="Normales" className="text-right font-mono">{formatMinutesToHours(item.summary.regularMinutes)}</TableCell>
                          <TableCell data-label="Extras 50%" className="text-right font-mono text-warning">{formatMinutesToHours(item.summary.overtime50Minutes)}</TableCell>
                          <TableCell data-label="Extras 100%" className="text-right font-mono text-primary">{formatMinutesToHours(item.summary.overtime100Minutes)}</TableCell>
                          <TableCell data-label="Nocturnas" className="text-right font-mono">{formatMinutesToHours(item.summary.nightMinutes)}</TableCell>
                          <TableCell data-label="Descanso <12h" className="text-center">
                            {item.summary.restViolations.length > 0 ? (
                              <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                                {item.summary.restViolations.length} alerta(s)
                              </Badge>
                            ) : (
                              <span className="text-xs text-success">OK</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
