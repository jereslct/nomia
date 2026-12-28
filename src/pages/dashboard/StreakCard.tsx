import { Flame, Star, ThumbsUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { toOrgDateKey, type ShiftSchedule } from "@/lib/attendanceTime";
import { isOnTime, type AttendanceRecord } from "./shared";

interface Props {
  isAdmin: boolean;
  loadingRecords: boolean;
  attendanceHistory: AttendanceRecord[];
  userId: string;
  scheduleConfig: ShiftSchedule;
}

export function StreakCard({ isAdmin, loadingRecords, attendanceHistory, userId, scheduleConfig }: Props) {
  return (
    <>
      {/* Gamification / Streak Card for employees */}
      {!isAdmin && !loadingRecords && (() => {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const userEntries = attendanceHistory
          .filter(r => r.record_type === "entrada" && r.user_id === userId && new Date(r.recorded_at) >= monthStart);
        const onTimeCount = userEntries.filter(r => isOnTime(r.recorded_at, scheduleConfig)).length;
        const totalEntries = userEntries.length;
        const pctOnTime = totalEntries > 0 ? Math.round((onTimeCount / totalEntries) * 100) : 0;

        let streak = 0;
        const sortedDates = [...new Set(userEntries.map(r => toOrgDateKey(r.recorded_at)))].sort().reverse();
        for (const dateStr of sortedDates) {
          const dayEntry = userEntries.find(r => toOrgDateKey(r.recorded_at) === dateStr);
          if (dayEntry && isOnTime(dayEntry.recorded_at, scheduleConfig)) {
            streak++;
          } else break;
        }

        if (totalEntries === 0) return null;

        return (
          <Card className="glass-card mt-6">
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {streak >= 5 ? <Flame className="h-5 w-5" aria-hidden /> : streak >= 3 ? <Star className="h-5 w-5" aria-hidden /> : <ThumbsUp className="h-5 w-5" aria-hidden />}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">
                    {pctOnTime >= 90
                      ? `¡Excelente! Llegaste a tiempo el ${pctOnTime}% del mes`
                      : pctOnTime >= 70
                        ? `Buen trabajo: ${pctOnTime}% de puntualidad este mes`
                        : `Puntualidad este mes: ${pctOnTime}%`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {streak > 0 ? `Racha actual: ${streak} día${streak > 1 ? "s" : ""} consecutivo${streak > 1 ? "s" : ""} a tiempo` : "Empezá una racha llegando a tiempo mañana"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}
    </>
  );
}
