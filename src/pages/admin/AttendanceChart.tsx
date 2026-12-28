import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart3 } from "lucide-react";
import { PieChart, Pie, Cell } from "recharts";
import { chartConfig, STATUS_CHART_COLORS } from "./shared";

interface Props {
  totalCount: number;
  pieData: { name: string; value: number; key: string }[];
  presentCount: number;
  lateCount: number;
  absentCount: number;
  finishedCount: number;
}

export function AttendanceChart({ totalCount, pieData, presentCount, lateCount, absentCount, finishedCount }: Props) {
  return (
    <>
      {/* Attendance Chart */}
      {totalCount > 0 && (
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="w-5 h-5" />
              Distribución de Asistencia Hoy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row items-center gap-6">
              <ChartContainer config={chartConfig} className="h-[200px] w-full max-w-[250px]">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.key} fill={STATUS_CHART_COLORS[entry.key]} aria-label={`${entry.name}: ${entry.value}`} />
                    ))}
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent />} />
                </PieChart>
              </ChartContainer>
              <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-success" />
                  <span className="text-muted-foreground">En Horario:</span>
                  <span className="font-semibold">{presentCount}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-warning" />
                  <span className="text-muted-foreground">Tarde:</span>
                  <span className="font-semibold">{lateCount}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-destructive" />
                  <span className="text-muted-foreground">Ausentes:</span>
                  <span className="font-semibold">{absentCount}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-accent" />
                  <span className="text-muted-foreground">Finalizados:</span>
                  <span className="font-semibold">{finishedCount}</span>
                </div>
                <div className="col-span-2 pt-2 border-t">
                  <span className="text-muted-foreground">Total empleados:</span>
                  <span className="font-bold ml-2">{totalCount}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
