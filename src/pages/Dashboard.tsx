import { TodayExceptions } from "./dashboard/TodayExceptions";
import { Seo } from "@/components/Seo";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { QrCode, LogOut, ScanLine, ChevronRight, Loader2, AlertCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { useScheduleConfig } from "@/hooks/useScheduleConfig";
import { useWorkShifts } from "@/hooks/useWorkShifts";
import { usePendingInvitations } from "@/hooks/usePendingInvitations";
import { supabase } from "@/integrations/supabase/client";
import { getOrgMonthBoundsUtc, pairAttendanceSessions, toOrgDateKey } from "@/lib/attendanceTime";
import { ActiveQrCard } from "./dashboard/ActiveQrCard";
import { MonthStats } from "./dashboard/MonthStats";
import { Notifications } from "./dashboard/Notifications";
import { PendingAlert } from "./dashboard/PendingAlert";
import { QuickActions } from "./dashboard/QuickActions";
import { RecentActivity } from "./dashboard/RecentActivity";
import { ScheduleCard } from "./dashboard/ScheduleCard";
import { StreakCard } from "./dashboard/StreakCard";
import { type AttendanceRecord } from "./dashboard/shared";

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, profile, isAdmin, loading, signOut } = useAuth();
  const { config: scheduleConfig, formatted: scheduleFormatted } = useScheduleConfig();
  const { shifts, loading: shiftsLoading } = useWorkShifts();
  const { pendingCount, pendingInvitations, loading: loadingInvitations } = usePendingInvitations(user?.id, isAdmin);
  const [alertDismissed, setAlertDismissed] = useState(false);

  const [attendanceHistory, setAttendanceHistory] = useState<AttendanceRecord[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [activeQrCode, setActiveQrCode] = useState<string | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [recordsFailed, setRecordsFailed] = useState(false);
  const [monthlyStats, setMonthlyStats] = useState<{ daysWorked: number; totalHours: number; totalMinutes: number }>({ daysWorked: 0, totalHours: 0, totalMinutes: 0 });

  useEffect(() => {
    if (!loading && !user) {
      navigate(ROUTES.ACCESO);
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user && isAdmin !== undefined) {
      fetchAttendanceRecords();
      fetchMonthlyStats();
      if (isAdmin) {
        fetchActiveQrCode();
      }
    }
  }, [user, isAdmin]);

  const fetchAttendanceRecords = async () => {
    if (!user) return;

    try {
      // Admins see all records, users see only their own
      let query = supabase
        .from("attendance_records")
        .select(
          `
          id,
          user_id,
          record_type,
          recorded_at,
          verification_status,
          location_id,
          locations (name, organization_id, organizations (name))
        `
        )
        .order("recorded_at", { ascending: false });

      // If not admin, filter by user_id
      if (!isAdmin) {
        query = query.eq("user_id", user.id);
      }

      const { data, error } = await query;

      if (error) throw error;
      setRecordsFailed(false);

      // Fetch profiles for the records
      const userIds = [...new Set((data || []).map((r) => r.user_id).filter(Boolean))] as string[];
      const profilesMap = new Map<string, { full_name: string }>();

      if (userIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", userIds);

        profiles?.forEach((p) => {
          profilesMap.set(p.user_id, { full_name: p.full_name });
        });
      }

      const recordsWithProfiles = (data || []).map((r) => ({
        ...r,
        profiles: r.user_id ? profilesMap.get(r.user_id) || null : null,
      })) as AttendanceRecord[];

      setAttendanceHistory(recordsWithProfiles);

      // Filter today's records for current user only (using org timezone)
      const todayKey = toOrgDateKey(new Date());
      const todayUserRecs = recordsWithProfiles.filter(
        (r) => r.user_id === user.id && toOrgDateKey(r.recorded_at) === todayKey
      );
      setTodayRecords(todayUserRecs);
    } catch (error) {
      console.error("Error fetching attendance:", error);
      setRecordsFailed(true);
    } finally {
      setLoadingRecords(false);
    }
  };

  const fetchMonthlyStats = async () => {
    if (!user) return;

    try {
      const { startUtcIso, endUtcIso } = getOrgMonthBoundsUtc(new Date());

      let query = supabase
        .from("attendance_records")
        .select("user_id, record_type, recorded_at, verification_status")
        .gte("recorded_at", startUtcIso)
        .lte("recorded_at", endUtcIso)
        .order("recorded_at", { ascending: true });

      if (!isAdmin) {
        query = query.eq("user_id", user.id);
      }

      const { data, error } = await query;
      if (error || !data) return;

      const byUser = new Map<string, typeof data>();
      for (const r of data) {
        if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
        byUser.get(r.user_id)!.push(r);
      }

      let totalMinutesAll = 0;
      const daysWithEntry = new Set<string>();

      byUser.forEach((userRecs, uid) => {
        for (const r of userRecs) {
          if (r.record_type === "entrada") {
            daysWithEntry.add(`${uid}_${toOrgDateKey(r.recorded_at)}`);
          }
        }
        const { pairs } = pairAttendanceSessions(userRecs);
        for (const pair of pairs) {
          totalMinutesAll += pair.durationMinutes;
        }
      });

      setMonthlyStats({
        daysWorked: daysWithEntry.size,
        totalHours: Math.floor(totalMinutesAll / 60),
        totalMinutes: Math.round(totalMinutesAll % 60),
      });
    } catch (error) {
      console.error("Error fetching monthly stats:", error);
    }
  };

  const fetchActiveQrCode = async () => {
    if (!user) return;

    try {
      // Get the most recent non-expired QR code created by this admin
      const { data: qrCode, error } = await supabase
        .from("qr_codes")
        .select("code")
        .eq("created_by", user.id)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && qrCode) {
        setActiveQrCode(qrCode.code);
      } else {
        setActiveQrCode(null);
      }
    } catch (error) {
      console.error("Error fetching active QR code:", error);
      setActiveQrCode(null);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate(ROUTES.HOME);
  };



  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  const todayEntradas = todayRecords.filter(r => r.record_type === "entrada");
  const todaySalidas = todayRecords.filter(r => r.record_type === "salida");
  const todayEntrada = todayEntradas[0]; // most recent (desc order)
  const todaySalida = todaySalidas[0];
  const entryCountToday = todayEntradas.length;
  const exitCountToday = todaySalidas.length;

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Panel — Nomia" description="Panel principal de Nomia: fichá tu entrada y salida y revisá tu actividad reciente." path="/panel" noindex />
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center lg:hidden">
              <QrCode className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Nomia</h1>
              <p className="text-xs text-muted-foreground">
                {isAdmin ? "Panel de Administrador" : "Panel de Usuario"}
              </p>
            </div>
                      </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Notifications
                pendingCount={pendingCount}
                pendingInvitations={pendingInvitations}
                loadingInvitations={loadingInvitations}
              />
            )}
            <Link to={ROUTES.PERFIL} className="hidden sm:flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted/50 transition-colors group">
              <div className="text-right">
                <p className="text-sm font-medium group-hover:text-primary transition-colors">{profile?.full_name || user.email}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
            </Link>
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Cerrar sesión">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
        {isAdmin && (
          <TodayExceptions
            records={attendanceHistory}
            loading={loadingRecords}
            failed={recordsFailed}
            onRetry={() => { setLoadingRecords(true); fetchAttendanceRecords(); }}
            scheduleConfig={scheduleConfig}
          />
        )}

        <PendingAlert
          isAdmin={isAdmin}
          pendingCount={pendingCount}
          alertDismissed={alertDismissed}
          setAlertDismissed={setAlertDismissed}
        />

        {/* Entry Reminder for employees */}
        {!isAdmin && !loadingRecords && todayRecords.filter(r => r.record_type === "entrada").length === 0 && (() => {
          const now = new Date();
          const entryLimit = scheduleConfig.entryHour * 60 + scheduleConfig.entryMinute + scheduleConfig.entryToleranceMinutes;
          const currentMin = now.getHours() * 60 + now.getMinutes();
          return currentMin >= entryLimit;
        })() && (
          <div className="flex items-center gap-3 p-4 bg-warning/10 border border-warning/30 rounded-xl animate-in fade-in">
            <AlertCircle className="w-5 h-5 text-warning shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-warning">Aún no marcaste tu entrada</p>
              <p className="text-xs text-muted-foreground">
                Tu horario de entrada era a las {String(scheduleConfig.entryHour).padStart(2, "0")}:{String(scheduleConfig.entryMinute).padStart(2, "0")}. Escaneá el código QR lo antes posible.
              </p>
            </div>
            <Link to={ROUTES.ESCANEAR}>
              <Button variant="outline" size="sm" className="shrink-0">
                <ScanLine className="w-4 h-4 mr-1" />
                Escanear
              </Button>
            </Link>
          </div>
        )}

        <QuickActions
          isAdmin={isAdmin}
        />

        {/* Info Cards Row */}
        <div className={`grid gap-6 ${isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
          <ScheduleCard
            isAdmin={isAdmin}
            shifts={shifts}
            shiftsLoading={shiftsLoading}
            scheduleFormatted={scheduleFormatted}
            scheduleConfig={scheduleConfig}
            todayEntrada={todayEntrada}
            todaySalida={todaySalida}
            entryCountToday={entryCountToday}
            exitCountToday={exitCountToday}
          />

          <ActiveQrCard
            isAdmin={isAdmin}
            activeQrCode={activeQrCode}
          />

          <MonthStats
            isAdmin={isAdmin}
            attendanceHistory={attendanceHistory}
            scheduleConfig={scheduleConfig}
          />
        </div>

        <StreakCard
          isAdmin={isAdmin}
          loadingRecords={loadingRecords}
          attendanceHistory={attendanceHistory}
          userId={user.id}
          scheduleConfig={scheduleConfig}
        />

        <RecentActivity
          loadingRecords={loadingRecords}
          attendanceHistory={attendanceHistory}
          isAdmin={isAdmin}
          scheduleConfig={scheduleConfig}
        />
      </main>
    </div>
  );
};

export default Dashboard;
