import { ErrorState } from "@/components/ErrorState";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Seo } from "@/components/Seo";
import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Loader2, Search, Users, RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { useScheduleConfig } from "@/hooks/useScheduleConfig";
import { supabase } from "@/integrations/supabase/client";
import {
  isEntryOnTime,
  pairAttendanceSessions,
  parseWorkShiftToSchedule,
  resolveEmployeeSchedule,
  toOrgDateKey,
  type ShiftSchedule,
} from "@/lib/attendanceTime";
import {
  exportToCSV,
  exportToExcel,
  exportMultiSheetExcel,
  buildTimestamp,
} from "@/lib/exportUtils";
import { calculateEmployeeLaborSummary, type LaborAttendanceRecord } from "@/lib/laborEngineAr";
import {
  KIT_EQUIPO_WHATSAPP_TEMPLATE,
  exportBejermanExcel,
  openPrintableCircularArt71,
  openPrintableMonthlySheet,
  type NamedLaborSummary,
} from "@/lib/laborDocumentGenerators";
import { useToast } from "@/hooks/use-toast";
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subMonths,
  format,
  eachDayOfInterval,
  startOfDay,
  endOfDay,
} from "date-fns";
import { es } from "date-fns/locale";
import { EmployeeReportTable } from "./admin-reports/EmployeeReportTable";
import { ExportMenu } from "./admin-reports/ExportMenu";
import { GlobalStats } from "./admin-reports/GlobalStats";
import { ReportFilters } from "./admin-reports/ReportFilters";
import { ReportTabs } from "./admin-reports/ReportTabs";
import { PERIOD_OPTIONS, getActiveOrgIds, type AttendanceRecord, type DailyData, type EmployeeReport, type LocationInfo, type OrgInfo, type PeriodType, type ProfileInfo } from "./admin-reports/shared";

const AdminReports = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { config: scheduleConfig } = useScheduleConfig();

  const [period, setPeriod] = useState<PeriodType>("this_month");
  const [customStart, setCustomStart] = useState<Date | undefined>(startOfMonth(new Date()));
  const [customEnd, setCustomEnd] = useState<Date | undefined>(new Date());
  const [orgFilter, setOrgFilter] = useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = useState<string>("all");

  // Employee table filters & sorting
  const [tableSearch, setTableSearch] = useState("");
  const [tableSortKey, setTableSortKey] = useState<keyof EmployeeReport | "">("lateDays");
  const [tableSortAsc, setTableSortAsc] = useState(false);
  const [punctualityFilter, setPunctualityFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [tableCurrentPage, setTableCurrentPage] = useState(1);
  const TABLE_PAGE_SIZE = 10;

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [profiles, setProfiles] = useState<Map<string, ProfileInfo>>(new Map());
  const [locations, setLocations] = useState<Map<string, LocationInfo>>(new Map());
  const [assignedShiftByUser, setAssignedShiftByUser] = useState<Map<string, ShiftSchedule>>(new Map());
  const [organizations, setOrganizations] = useState<OrgInfo[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [loadingData, setLoadingData] = useState(true);
  const [dataFailed, setDataFailed] = useState(false);

  useEffect(() => {
    if (!authLoading && (!user || !isAdmin)) {
      navigate(ROUTES.PANEL);
    }
  }, [user, isAdmin, authLoading, navigate]);

  useEffect(() => {
    if (!authLoading && user && isAdmin) {
      fetchOrganizations();
    }
  }, [user, isAdmin, authLoading]);

  // When orgs finish loading, do initial fetch
  useEffect(() => {
    if (!loadingOrgs) {
      if (organizations.length > 0) {
        fetchRecords(getActiveOrgIds(organizations, orgFilter));
      } else {
        setLoadingData(false);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingOrgs]);

  // Re-fetch when org filter or period changes
  useEffect(() => {
    if (!loadingOrgs && organizations.length > 0) {
      fetchRecords(getActiveOrgIds(organizations, orgFilter));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgFilter, period, customStart, customEnd]);

  // Reset employee filter when org changes
  useEffect(() => {
    setEmployeeFilter("all");
  }, [orgFilter]);

  const getDateRange = (): { start: Date; end: Date } => {
    const now = new Date();
    switch (period) {
      case "this_week":
        return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
      case "this_month":
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case "last_month": {
        const lastMonth = subMonths(now, 1);
        return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
      }
      case "custom": {
        const start = customStart ?? startOfMonth(now);
        const end = customEnd ?? now;
        const [s, e] = start <= end ? [start, end] : [end, start];
        return { start: startOfDay(s), end: endOfDay(e) };
      }
    }
  };

  const fetchOrganizations = async () => {
    if (!user) return;
    setLoadingOrgs(true);
    const { data } = await supabase
      .from("organizations")
      .select("id, name")
      .order("name");
    setOrganizations(data || []);
    setLoadingOrgs(false);
  };

const fetchRecords = async (orgIds: string[]) => {
    if (!user || orgIds.length === 0) {
      setRecords([]);
      setProfiles(new Map());
      setLoadingData(false);
      return;
    }
    setLoadingData(true);
    setDataFailed(false);

    try {
      const { start, end } = getDateRange();

      const { data: orgLocations } = await supabase
        .from("locations")
        .select("id, name")
        .in("organization_id", orgIds);

      const locationIds = orgLocations?.map((l) => l.id) || [];
      if (locationIds.length === 0) {
        setRecords([]);
        setProfiles(new Map());
        setLocations(new Map());
        setLoadingData(false);
        return;
      }

      const locMap = new Map<string, LocationInfo>();
      orgLocations?.forEach((l) => locMap.set(l.id, { id: l.id, name: l.name }));
      setLocations(locMap);

      const { data, error } = await supabase
        .from("attendance_records")
        .select("id, user_id, record_type, recorded_at, location_id")
        .in("location_id", locationIds)
        .gte("recorded_at", start.toISOString())
        .lte("recorded_at", end.toISOString())
        .order("recorded_at", { ascending: true });

      if (error) throw error;

      const recs = data || [];
      setRecords(recs);

      const [{ data: orgShifts }, { data: assignments }] = await Promise.all([
        supabase
          .from("work_shifts")
          .select("id, start_time, end_time, entry_grace_minutes, exit_grace_minutes")
          .in("organization_id", orgIds),
        supabase
          .from("employee_assignments")
          .select("user_id, shift_id")
          .in("organization_id", orgIds)
          .not("shift_id", "is", null),
      ]);

      const shiftById = new Map<string, ShiftSchedule>();
      orgShifts?.forEach((s) => shiftById.set(s.id, parseWorkShiftToSchedule(s)));
      const nextAssigned = new Map<string, ShiftSchedule>();
      assignments?.forEach((a) => {
        if (a.shift_id) {
          const schedule = shiftById.get(a.shift_id);
          if (schedule) nextAssigned.set(a.user_id, schedule);
        }
      });
      setAssignedShiftByUser(nextAssigned);

      const userIds = [...new Set(recs.map((r) => r.user_id))];
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", userIds);

        const map = new Map<string, ProfileInfo>();
        profs?.forEach((p) => map.set(p.user_id, p));
        setProfiles(map);
      } else {
        setProfiles(new Map());
      }
    } catch (err) {
      console.error("Error fetching reports data:", err);
      setDataFailed(true);
    } finally {
      setLoadingData(false);
    }
  };

  const handleRefresh = () => {
    const ids = getActiveOrgIds(organizations, orgFilter);
    fetchRecords(ids);
  };

  const filteredRecords = useMemo(() => {
    if (employeeFilter === "all") return records;
    return records.filter((r) => r.user_id === employeeFilter);
  }, [records, employeeFilter]);

  const toLocalDateStr = (isoStr: string): string => toOrgDateKey(isoStr);

  const isOnTime = (recordedAt: string, userId?: string): boolean => {
    const schedule = userId
      ? resolveEmployeeSchedule(userId, assignedShiftByUser, scheduleConfig)
      : scheduleConfig;
    return isEntryOnTime(recordedAt, schedule);
  };

  const employeeReports = useMemo((): EmployeeReport[] => {
    const byUser = new Map<string, AttendanceRecord[]>();
    for (const r of filteredRecords) {
      if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
      byUser.get(r.user_id)!.push(r);
    }

    const reports: EmployeeReport[] = [];
    byUser.forEach((userRecs, userId) => {
      const entriesByDate = new Map<string, Date[]>();
      for (const r of userRecs) {
        if (r.record_type !== "entrada") continue;
        const dateKey = toLocalDateStr(r.recorded_at);
        if (!entriesByDate.has(dateKey)) entriesByDate.set(dateKey, []);
        entriesByDate.get(dateKey)!.push(new Date(r.recorded_at));
      }

      let totalDays = 0;
      let onTimeDays = 0;
      let lateDays = 0;
      let totalMinutesAll = 0;

      entriesByDate.forEach((entries, dateKey) => {
        if (entries.length === 0) return;
        totalDays++;

        const firstEntry = userRecs
          .filter((r) => r.record_type === "entrada" && toLocalDateStr(r.recorded_at) === dateKey)
          .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())[0];

        if (firstEntry && isOnTime(firstEntry.recorded_at, userId)) {
          onTimeDays++;
        } else {
          lateDays++;
        }
      });

      const { pairs } = pairAttendanceSessions(userRecs);
      for (const pair of pairs) {
        totalMinutesAll += pair.durationMinutes;
      }

      const punctualityPct = totalDays > 0 ? Math.round((onTimeDays / totalDays) * 100) : 0;

      reports.push({
        userId,
        name: profiles.get(userId)?.full_name || `Usuario ${userId.slice(0, 8)}`,
        totalDays,
        onTimeDays,
        lateDays,
        totalHours: Math.floor(totalMinutesAll / 60),
        totalMinutes: Math.round(totalMinutesAll % 60),
        punctualityPct,
      });
    });

    return reports.sort((a, b) => b.lateDays - a.lateDays);
  }, [filteredRecords, profiles, scheduleConfig, assignedShiftByUser]);

  const globalStats = useMemo(() => {
    const totalEmployees = employeeReports.length;
    const totalDaysAll = employeeReports.reduce((sum, e) => sum + e.totalDays, 0);
    const totalOnTime = employeeReports.reduce((sum, e) => sum + e.onTimeDays, 0);
    const totalLate = employeeReports.reduce((sum, e) => sum + e.lateDays, 0);
    const totalMinutes = employeeReports.reduce((sum, e) => sum + e.totalHours * 60 + e.totalMinutes, 0);
    const punctualityPct = totalDaysAll > 0 ? Math.round((totalOnTime / totalDaysAll) * 100) : 0;
    const avgHoursPerDay = totalDaysAll > 0 ? (totalMinutes / 60 / totalDaysAll).toFixed(1) : "0";

    return { totalEmployees, totalDaysAll, totalOnTime, totalLate, totalMinutes, punctualityPct, avgHoursPerDay };
  }, [employeeReports]);

  const dailyChartData = useMemo((): DailyData[] => {
    const { start, end } = getDateRange();
    const today = new Date();
    const effectiveEnd = end > today ? today : end;
    // Guard: custom ranges fully in the future produce a reversed interval
    if (start > effectiveEnd) {
      return [];
    }
    const days = eachDayOfInterval({ start, end: effectiveEnd });

    return days.map((day) => {
      const dayStr = format(day, "yyyy-MM-dd");
      const dayEntries = filteredRecords.filter(
        (r) => r.record_type === "entrada" && toLocalDateStr(r.recorded_at) === dayStr
      );
      const onTimeCount = dayEntries.filter((r) => isOnTime(r.recorded_at, r.user_id)).length;
      const lateCount = dayEntries.length - onTimeCount;

      return {
        date: dayStr,
        label: format(day, "EEE dd", { locale: es }),
        entradas: dayEntries.length,
        aTiempo: onTimeCount,
        tarde: lateCount,
      };
    });
  }, [filteredRecords, period, customStart, customEnd, scheduleConfig, assignedShiftByUser]);

  const pieData = useMemo(() => {
    return [
      { name: "A tiempo", value: globalStats.totalOnTime },
      { name: "Tarde", value: globalStats.totalLate },
    ].filter((d) => d.value > 0);
  }, [globalStats]);

  const uniqueEmployees = useMemo(() => {
    const ids = [...new Set(records.map((r) => r.user_id))];
    return ids.map((id) => ({
      id,
      name: profiles.get(id)?.full_name || `Usuario ${id.slice(0, 8)}`,
    }));
  }, [records, profiles]);

  const toggleSort = (key: keyof EmployeeReport) => {
    if (tableSortKey === key) {
      setTableSortAsc(!tableSortAsc);
    } else {
      setTableSortKey(key);
      setTableSortAsc(key === "name"); // name defaults ascending, numbers descending
    }
  };

  const sortedEmployeeReports = useMemo(() => {
    let filtered = employeeReports;

    // Search filter
    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      filtered = filtered.filter((e) => e.name.toLowerCase().includes(q));
    }

    // Punctuality filter
    if (punctualityFilter !== "all") {
      filtered = filtered.filter((e) => {
        if (punctualityFilter === "high") return e.punctualityPct >= 80;
        if (punctualityFilter === "medium") return e.punctualityPct >= 50 && e.punctualityPct < 80;
        if (punctualityFilter === "low") return e.punctualityPct < 50;
        return true;
      });
    }

    // Sort
    if (tableSortKey) {
      filtered = [...filtered].sort((a, b) => {
        const aVal = a[tableSortKey];
        const bVal = b[tableSortKey];
        if (typeof aVal === "string" && typeof bVal === "string") {
          return tableSortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return tableSortAsc ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
      });
    }

    return filtered;
  }, [employeeReports, tableSearch, punctualityFilter, tableSortKey, tableSortAsc]);

  const summaryColumns = [
    { header: "Empleado", accessor: (e: EmployeeReport) => e.name },
    { header: "Días trabajados", accessor: (e: EmployeeReport) => e.totalDays },
    { header: "A tiempo", accessor: (e: EmployeeReport) => e.onTimeDays },
    { header: "Tarde", accessor: (e: EmployeeReport) => e.lateDays },
    { header: "% Puntualidad", accessor: (e: EmployeeReport) => `${e.punctualityPct}%` },
    { header: "Horas totales", accessor: (e: EmployeeReport) => `${e.totalHours}h ${e.totalMinutes}m` },
  ];

  const detailColumns = [
    { header: "Empleado", accessor: (r: AttendanceRecord) => profiles.get(r.user_id)?.full_name || r.user_id.slice(0, 8) },
    { header: "Fecha", accessor: (r: AttendanceRecord) => format(new Date(r.recorded_at), "dd/MM/yyyy") },
    { header: "Hora", accessor: (r: AttendanceRecord) => format(new Date(r.recorded_at), "HH:mm:ss") },
    { header: "Tipo", accessor: (r: AttendanceRecord) => r.record_type === "entrada" ? "Entrada" : "Salida" },
    { header: "Ubicación", accessor: (r: AttendanceRecord) => locations.get(r.location_id)?.name || "—" },
    { header: "Puntualidad", accessor: (r: AttendanceRecord) => {
      if (r.record_type !== "entrada") return "—";
      return isOnTime(r.recorded_at, r.user_id) ? "A tiempo" : "Tarde";
    }},
  ];

  const tableTotalPages = Math.max(1, Math.ceil(sortedEmployeeReports.length / TABLE_PAGE_SIZE));
  const paginatedReports = useMemo(
    () => sortedEmployeeReports.slice((tableCurrentPage - 1) * TABLE_PAGE_SIZE, tableCurrentPage * TABLE_PAGE_SIZE),
    [sortedEmployeeReports, tableCurrentPage]
  );

  // Reset page when filters change
  useEffect(() => {
    setTableCurrentPage(1);
  }, [tableSearch, punctualityFilter, tableSortKey, tableSortAsc]);

  const ts = buildTimestamp();
  const periodSuffix = PERIOD_OPTIONS.find((o) => o.value === period)?.label.toLowerCase().replace(/ /g, "_") ?? period;

  const handleExportSummaryCSV = () => {
    exportToCSV(employeeReports, summaryColumns, `resumen_asistencia_${periodSuffix}_${ts}.csv`);
  };

  const handleExportSummaryExcel = () => {
    exportToExcel(employeeReports, summaryColumns, `resumen_asistencia_${periodSuffix}_${ts}.xlsx`, "Resumen");
  };

  const handleExportDetailCSV = () => {
    const sorted = [...filteredRecords].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );
    exportToCSV(sorted, detailColumns, `detalle_asistencia_${periodSuffix}_${ts}.csv`);
  };

  const handleExportDetailExcel = () => {
    const sorted = [...filteredRecords].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );
    exportToExcel(sorted, detailColumns, `detalle_asistencia_${periodSuffix}_${ts}.xlsx`, "Detalle");
  };

  const handleExportCompleteExcel = () => {
    const sortedRecords = [...filteredRecords].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );

    const summaryHeaders = summaryColumns.map((c) => c.header);
    const summaryRows = employeeReports.map((e) =>
      summaryColumns.map((c) => c.accessor(e))
    );

    const detailHeaders = detailColumns.map((c) => c.header);
    const detailRows = sortedRecords.map((r) =>
      detailColumns.map((c) => c.accessor(r))
    );

    exportMultiSheetExcel(
      [
        { name: "Resumen", headers: summaryHeaders, rows: summaryRows },
        { name: "Detalle registros", headers: detailHeaders, rows: detailRows },
      ],
      `reporte_completo_${periodSuffix}_${ts}.xlsx`,
    );
  };

  const lctSummaries = useMemo((): NamedLaborSummary[] => {
    const byUser = new Map<string, LaborAttendanceRecord[]>();
    for (const r of filteredRecords) {
      if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
      byUser.get(r.user_id)!.push({
        id: r.id,
        user_id: r.user_id,
        record_type: r.record_type,
        recorded_at: r.recorded_at,
        location_id: r.location_id,
        location_name: locations.get(r.location_id)?.name,
      });
    }

    const items: NamedLaborSummary[] = [];
    byUser.forEach((userRecs, uid) => {
      items.push({
        fullName: profiles.get(uid)?.full_name || `Usuario ${uid.slice(0, 8)}`,
        summary: calculateEmployeeLaborSummary(userRecs),
      });
    });

    return items.sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [filteredRecords, profiles, locations]);

  const lctTotals = useMemo(() => {
    return lctSummaries.reduce(
      (acc, item) => ({
        regular: acc.regular + item.summary.regularMinutes,
        ot50: acc.ot50 + item.summary.overtime50Minutes,
        ot100: acc.ot100 + item.summary.overtime100Minutes,
        night: acc.night + item.summary.nightMinutes,
        restAlerts: acc.restAlerts + item.summary.restViolations.length,
      }),
      { regular: 0, ot50: 0, ot100: 0, night: 0, restAlerts: 0 }
    );
  }, [lctSummaries]);

  const activeOrgName =
    orgFilter === "all"
      ? organizations[0]?.name || "Mi Organización"
      : organizations.find((o) => o.id === orgFilter)?.name || "Mi Organización";

  const handleExportBejerman = () => {
    const profileMap = new Map<string, string>();
    profiles.forEach((p, id) => profileMap.set(id, p.full_name));
    const locationMap = new Map<string, string>();
    locations.forEach((l, id) => locationMap.set(id, l.name));
    exportBejermanExcel(
      lctSummaries,
      filteredRecords.map((r) => ({ ...r, location_name: locationMap.get(r.location_id) })),
      profileMap,
      locationMap,
      periodLabel
    );
  };

  const handlePrintMonthlyPdf = () => {
    const ok = openPrintableMonthlySheet({
      organizationName: activeOrgName,
      periodLabel,
      items: lctSummaries,
    });
    if (!ok) {
      toast({
        title: "Ventana bloqueada",
        description: "Habilitá las ventanas emergentes para imprimir o guardar el PDF.",
        variant: "destructive",
      });
    }
  };

  const handlePrintCircular = () => {
    const ok = openPrintableCircularArt71({ organizationName: activeOrgName });
    if (!ok) {
      toast({
        title: "Ventana bloqueada",
        description: "Habilitá las ventanas emergentes para imprimir la circular Art. 71 LCT.",
        variant: "destructive",
      });
    }
  };

  const handleCopyWhatsAppKit = async () => {
    try {
      await navigator.clipboard.writeText(KIT_EQUIPO_WHATSAPP_TEMPLATE);
      toast({
        title: "Mensaje copiado",
        description: "Ya podés pegarlo en el grupo de WhatsApp de tu equipo.",
      });
    } catch {
      toast({
        title: "No se pudo copiar",
        description: "Verificá los permisos del portapapeles en tu navegador.",
        variant: "destructive",
      });
    }
  };

  if (authLoading || loadingOrgs) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const { start: rangeStart, end: rangeEnd } = getDateRange();
  const periodLabel = `${format(rangeStart, "d MMM", { locale: es })} - ${format(rangeEnd, "d MMM yyyy", { locale: es })}`;

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Reportes de asistencia — Nomia" description="Reportes y estadísticas de asistencia del personal." path="/admin/reportes" noindex />
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 min-h-16 py-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="icon" className="lg:hidden">
              <Link to={ROUTES.PANEL} aria-label="Volver">
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </Button>
            <div>
              <h1 className="font-bold text-lg">Reportes</h1>
              <p className="text-xs text-muted-foreground">{periodLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleRefresh} disabled={loadingData} aria-label="Actualizar datos">
              <RefreshCw className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`} />
            </Button>
            <ExportMenu
              filteredRecords={filteredRecords}
              employeeReports={employeeReports}
              lctSummaries={lctSummaries}
              handleExportSummaryCSV={handleExportSummaryCSV}
              handleExportSummaryExcel={handleExportSummaryExcel}
              handleExportDetailCSV={handleExportDetailCSV}
              handleExportDetailExcel={handleExportDetailExcel}
              handleExportCompleteExcel={handleExportCompleteExcel}
              handleExportBejerman={handleExportBejerman}
              handlePrintMonthlyPdf={handlePrintMonthlyPdf}
              handlePrintCircular={handlePrintCircular}
            />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-7xl space-y-6">
        {organizations.length === 0 ? (
          <Card className="glass-card">
            <CardContent className="py-12 text-center">
              <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
              <p className="text-muted-foreground">No se encontró ninguna organización</p>
              <p className="text-sm text-muted-foreground mt-1">Creá una organización primero desde el panel de administración</p>
              <Link to={ROUTES.ADMIN_EMPLEADOS} className="mt-4 inline-block">
                <Button variant="outline" size="sm">Ir a Organizaciones</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
        <>
        <ReportFilters
          period={period}
          setPeriod={setPeriod}
          customStart={customStart}
          setCustomStart={setCustomStart}
          customEnd={customEnd}
          setCustomEnd={setCustomEnd}
          organizations={organizations}
          orgFilter={orgFilter}
          setOrgFilter={setOrgFilter}
          uniqueEmployees={uniqueEmployees}
          employeeFilter={employeeFilter}
          setEmployeeFilter={setEmployeeFilter}
        />

        {dataFailed ? (
          <ErrorState message="No se pudieron cargar los reportes." onRetry={handleRefresh} />
        ) : loadingData ? (
          <ListSkeleton />
        ) : (
          <>
            <GlobalStats
              globalStats={globalStats}
            />

            <ReportTabs
              dailyChartData={dailyChartData}
              pieData={pieData}
              globalStats={globalStats}
              lctSummaries={lctSummaries}
              lctTotals={lctTotals}
              handleExportBejerman={handleExportBejerman}
              handlePrintMonthlyPdf={handlePrintMonthlyPdf}
              handlePrintCircular={handlePrintCircular}
              handleCopyWhatsAppKit={handleCopyWhatsAppKit}
            />

            <EmployeeReportTable
              sortedEmployeeReports={sortedEmployeeReports}
              employeeReports={employeeReports}
              paginatedReports={paginatedReports}
              tableSearch={tableSearch}
              setTableSearch={setTableSearch}
              punctualityFilter={punctualityFilter}
              setPunctualityFilter={setPunctualityFilter}
              toggleSort={toggleSort}
              tableTotalPages={tableTotalPages}
              tableCurrentPage={tableCurrentPage}
              setTableCurrentPage={setTableCurrentPage}
              TABLE_PAGE_SIZE={TABLE_PAGE_SIZE}
            />
          </>
        )}
        </>
        )}
      </main>
    </div>
  );
};

export default AdminReports;
