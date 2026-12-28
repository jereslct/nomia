import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getOrgMonthBoundsUtc, pairAttendanceSessions, toOrgDateKey } from "@/lib/attendanceTime";

interface MonthlyStats {
  daysWorked: number;
  totalHours: number;
  totalMinutes: number;
}

async function fetchMonthlyStats(userId: string, isAdmin: boolean): Promise<MonthlyStats> {
  const { startUtcIso, endUtcIso } = getOrgMonthBoundsUtc(new Date());

  let query = supabase
    .from("attendance_records")
    .select("user_id, record_type, recorded_at, verification_status")
    .gte("recorded_at", startUtcIso)
    .lte("recorded_at", endUtcIso)
    .order("recorded_at", { ascending: true });

  if (!isAdmin) {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query;
  if (error || !data) return { daysWorked: 0, totalHours: 0, totalMinutes: 0 };

  const byUser = new Map<string, typeof data>();
  for (const r of data) {
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
    byUser.get(r.user_id)!.push(r);
  }

  const daysWithEntry = new Set<string>();
  let totalMinutesWorked = 0;

  byUser.forEach((userRecs, uid) => {
    for (const r of userRecs) {
      if (r.record_type === "entrada") {
        daysWithEntry.add(`${uid}_${toOrgDateKey(r.recorded_at)}`);
      }
    }
    const { pairs } = pairAttendanceSessions(userRecs);
    for (const pair of pairs) {
      totalMinutesWorked += pair.durationMinutes;
    }
  });

  return {
    daysWorked: daysWithEntry.size,
    totalHours: Math.floor(totalMinutesWorked / 60),
    totalMinutes: Math.round(totalMinutesWorked % 60),
  };
}

export function useMonthlyStats(userId: string | undefined, isAdmin: boolean) {
  return useQuery({
    queryKey: ["monthly-stats", userId, isAdmin],
    queryFn: () => fetchMonthlyStats(userId!, isAdmin),
    enabled: !!userId,
    staleTime: 60_000,
  });
}
