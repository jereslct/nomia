import { ErrorState } from "@/components/ErrorState";
import { Seo } from "@/components/Seo";
import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw, Users, Loader2, BarChart3, ClipboardPen } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { useScheduleConfig } from "@/hooks/useScheduleConfig";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { resolveOrganizationId } from "@/lib/organizationAccess";
import { getOrgDayBoundsUtc, pairAttendanceSessions, parseWorkShiftToSchedule, resolveEmployeeSchedule, toOrgDateKey, type ShiftSchedule } from "@/lib/attendanceTime";
import { AttendanceChart } from "./admin/AttendanceChart";
import { AuditLog } from "./admin/AuditLog";
import { BranchStatus } from "./admin/BranchStatus";
import { ForgottenExits } from "./admin/ForgottenExits";
import { LiveMonitor } from "./admin/LiveMonitor";
import { ManualRecordDialog } from "./admin/ManualRecordDialog";
import { StatusCards } from "./admin/StatusCards";
import { formatTime, isLateForSchedule, type AttendanceRecord, type EmployeeStatus, type LocationOption, type StatusFilter } from "./admin/shared";

const Admin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, loading } = useAuth();
  const { config: scheduleConfig, organizationId: scheduleOrgId } = useScheduleConfig();
  const { toast } = useToast();
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [qrValue, setQrValue] = useState("");
  const [timeLeft, setTimeLeft] = useState(300);
  const [employees, setEmployees] = useState<EmployeeStatus[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const previousLateIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);

  // Manual registration state
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualUserId, setManualUserId] = useState("");
  const [manualRecordType, setManualRecordType] = useState<"entrada" | "salida">("entrada");
  const [manualDate, setManualDate] = useState("");
  const [manualTime, setManualTime] = useState("");
  const [manualLocationId, setManualLocationId] = useState("");
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [manualError, setManualError] = useState("");
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [allOrgs, setAllOrgs] = useState<{ id: string; name: string }[]>([]);
  const [allOrgEmployees, setAllOrgEmployees] = useState<{ user_id: string; full_name: string; org_id: string }[]>([]);
  const [manualOrgFilter, setManualOrgFilter] = useState<string>("all");
  const [auditEvents, setAuditEvents] = useState<{ id: string; event: string; created_at: string }[]>([]);
  const [openOver12h, setOpenOver12h] = useState<{ user_id: string; name: string; entryAt: string; location_id: string }[]>([]);
  const [branchOpeningMap, setBranchOpeningMap] = useState<Map<string, string>>(new Map());
  const [closingUserId, setClosingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate(ROUTES.PANEL);
    }
  }, [user, isAdmin, loading, navigate]);

  useEffect(() => {
    if (user && isAdmin) {
      fetchTodayAttendance();
      initializeLocation();
      fetchAllOrgEmployees();
    }
  }, [user, isAdmin]);

  // Real-time subscription
  useEffect(() => {
    if (!user || !isAdmin) return;

    const channel = supabase
      .channel("attendance-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_records",
        },
        () => {
          fetchTodayAttendance();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, isAdmin]);

  const initializeLocation = async () => {
    if (!user) return;

    try {
      let orgId = await resolveOrganizationId(user.id, isAdmin);
      if (!orgId) {
        const { data: existingOrgs } = await supabase
          .from("organizations")
          .select("id")
          .order("created_at", { ascending: true })
          .limit(1);
        orgId = existingOrgs?.[0]?.id ?? null;
      }
      if (!orgId) return;

      setOrganizationId(orgId);

      const { data: existingLocations } = await supabase
        .from("locations")
        .select("id")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1);

      const existingLocation = existingLocations?.[0] ?? null;

      if (existingLocation) {
        setLocationId(existingLocation.id);
      }
    } catch (error) {
      console.error("Error initializing location:", error);
    }
  };

  const fetchLocations = async (orgId: string) => {
    const { data } = await supabase
      .from("locations")
      .select("id, name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("created_at", { ascending: true });
    setLocations(data || []);
  };

  useEffect(() => {
    if (organizationId) {
      fetchLocations(organizationId);
    }
  }, [organizationId]);

  const fetchAllOrgEmployees = async () => {
    if (!user) return;
    try {
      const { data: orgs } = await supabase
        .from("organizations")
        .select("id, name")
        .order("created_at", { ascending: true });

      if (!orgs || orgs.length === 0) return;
      setAllOrgs(orgs);

      const allEmps: { user_id: string; full_name: string; org_id: string }[] = [];

      for (const org of orgs) {
        const { data: members } = await supabase
          .from("organization_members")
          .select("user_id")
          .eq("organization_id", org.id)
          .eq("status", "accepted")
          .not("user_id", "is", null);

        if (!members) continue;
        const memberIds = members.map((m) => m.user_id).filter((id): id is string => id !== null);
        if (memberIds.length === 0) continue;

        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", memberIds);

        profiles?.forEach((p) => {
          allEmps.push({ user_id: p.user_id, full_name: p.full_name, org_id: org.id });
        });
      }

      setAllOrgEmployees(allEmps);
    } catch (error) {
      console.error("Error fetching all org employees:", error);
    }
  };

  const filteredManualEmployees = useMemo(() => {
    if (manualOrgFilter === "all") return allOrgEmployees;
    return allOrgEmployees.filter((e) => e.org_id === manualOrgFilter);
  }, [allOrgEmployees, manualOrgFilter]);

  const openManualDialog = (employee?: EmployeeStatus) => {
    const now = new Date();
    setManualUserId(employee?.user_id || "");
    setManualRecordType(
      employee?.status === "presente" || employee?.status === "tarde" ? "salida" : "entrada"
    );
    setManualDate(toOrgDateKey(now));
    setManualTime(
      `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
    );
    setManualLocationId(locationId || locations[0]?.id || "");
    setManualOrgFilter("all");
    setManualError("");
    setManualDialogOpen(true);
  };

  // Auto-open manual dialog when navigated from Dashboard
  useEffect(() => {
    if (location.state?.openManualRegister) {
      openManualDialog();
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state]);

  const handleManualRecord = async () => {
    if (!manualUserId || !manualLocationId || !manualDate || !manualTime) {
      setManualError("Completá todos los campos para registrar la asistencia.");
      return;
    }

    setManualError("");
    setIsSubmittingManual(true);
    try {
      const recordedAt = new Date(`${manualDate}T${manualTime}:00`).toISOString();

      const { error } = await supabase.from("attendance_records").insert({
        user_id: manualUserId,
        record_type: manualRecordType,
        location_id: manualLocationId,
        recorded_at: recordedAt,
      });

      if (error) throw error;

      const empFromOrg = allOrgEmployees.find((e) => e.user_id === manualUserId);
      const empName = empFromOrg?.full_name || employees.find((e) => e.user_id === manualUserId)?.name || "el empleado";
      toast({
        title: "Registro creado",
        description: `${manualRecordType === "entrada" ? "Entrada" : "Salida"} registrada para ${empName} a las ${manualTime}.`,
      });

      setManualDialogOpen(false);
      fetchTodayAttendance();
    } catch (error) {
      console.error("Error creating manual record:", error);
      toast({
        title: "Error",
        description: "No se pudo crear el registro. Intentá de nuevo.",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const fetchOrgMembers = async (orgId: string): Promise<Map<string, { full_name: string; avatar_url: string | null }>> => {
    const membersMap = new Map<string, { full_name: string; avatar_url: string | null }>();

    const { data: members } = await supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", orgId)
      .eq("status", "accepted")
      .not("user_id", "is", null);

    if (!members) return membersMap;

    const memberUserIds = members
      .map((m) => m.user_id)
      .filter((id): id is string => id !== null);

    if (memberUserIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, full_name, avatar_url")
        .in("user_id", memberUserIds);

      profiles?.forEach((p) => {
        membersMap.set(p.user_id, { full_name: p.full_name, avatar_url: p.avatar_url });
      });
    }

    return membersMap;
  };

  const fetchTodayAttendance = async () => {
    try {
      const { dateKey, lookbackUtcIso } = getOrgDayBoundsUtc();

      const { data: records, error } = await supabase
        .from("attendance_records")
        .select(`
          id,
          user_id,
          record_type,
          recorded_at,
          location_id,
          locations (
            name,
            organization_id,
            organizations (
              name
            )
          )
        `)
        .gte("recorded_at", lookbackUtcIso)
        .order("recorded_at", { ascending: true });

      if (error) {
        console.error("Error fetching attendance:", error);
        setLoadFailed(true);
        setIsLoadingData(false);
        return;
      }

      setLoadFailed(false);
      const userIds = [...new Set(records?.map((r) => r.user_id) || [])];

      const profilesMap = new Map<string, { full_name: string; avatar_url: string | null }>();

      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, full_name, avatar_url")
          .in("user_id", userIds);

        profiles?.forEach((p) => {
          profilesMap.set(p.user_id, { full_name: p.full_name, avatar_url: p.avatar_url });
        });
      }

      const recordsWithProfiles = records?.map((r) => ({
        ...r,
        profiles: profilesMap.get(r.user_id) || null,
      })) || [];

      // Fetch all org members and assigned shifts
      const resolvedOrgId = organizationId || scheduleOrgId;
      let allMembersMap = new Map<string, { full_name: string; avatar_url: string | null }>();
      const assignedShiftByUser = new Map<string, ShiftSchedule>();
      if (resolvedOrgId) {
        allMembersMap = await fetchOrgMembers(resolvedOrgId);

        const [{ data: orgShifts }, { data: assignments }] = await Promise.all([
          supabase
            .from("work_shifts")
            .select("id, start_time, end_time, entry_grace_minutes, exit_grace_minutes")
            .eq("organization_id", resolvedOrgId),
          supabase
            .from("employee_assignments")
            .select("user_id, shift_id")
            .eq("organization_id", resolvedOrgId)
            .not("shift_id", "is", null),
        ]);

        const shiftById = new Map<string, ShiftSchedule>();
        orgShifts?.forEach((s) => {
          shiftById.set(s.id, parseWorkShiftToSchedule(s));
        });
        assignments?.forEach((a) => {
          if (a.shift_id) {
            const schedule = shiftById.get(a.shift_id);
            if (schedule) assignedShiftByUser.set(a.user_id, schedule);
          }
        });
      }

      processRecords(recordsWithProfiles as AttendanceRecord[], allMembersMap, dateKey, assignedShiftByUser);

      // Compute branch opening times and open shifts > 12h (owner alert tray)
      const opening = new Map<string, string>();
      const byUserOpen = new Map<string, AttendanceRecord[]>();
      for (const r of recordsWithProfiles) {
        if (r.record_type === "entrada" && toOrgDateKey(r.recorded_at) === dateKey && !opening.has(r.location_id)) {
          opening.set(r.location_id, formatTime(r.recorded_at));
        }
        if (!byUserOpen.has(r.user_id)) byUserOpen.set(r.user_id, []);
        byUserOpen.get(r.user_id)!.push(r as AttendanceRecord);
      }
      setBranchOpeningMap(opening);

      const overdue: { user_id: string; name: string; entryAt: string; location_id: string }[] = [];
      const nowMs = Date.now();
      byUserOpen.forEach((recs, uid) => {
        const { openEntry } = pairAttendanceSessions(recs, 24, nowMs);
        if (openEntry && nowMs - new Date(openEntry.recorded_at).getTime() >= 12 * 3600_000) {
          overdue.push({
            user_id: uid,
            name: openEntry.profiles?.full_name || allMembersMap.get(uid)?.full_name || `Usuario ${uid.slice(0, 8)}`,
            entryAt: openEntry.recorded_at,
            location_id: openEntry.location_id,
          });
        }
      });
      setOpenOver12h(overdue);

      if (resolvedOrgId) {
        const { data: logs } = await supabase
          .from("security_audit_events")
          .select("id, event, created_at")
          .eq("organization_id", resolvedOrgId)
          .order("created_at", { ascending: false })
          .limit(12);
        setAuditEvents((logs || []) as { id: string; event: string; created_at: string }[]);
      }
    } catch (error) {
      console.error("Error:", error);
      setLoadFailed(true);
    } finally {
      setIsLoadingData(false);
    }
  };

  const processRecords = (
    records: AttendanceRecord[],
    allMembersMap: Map<string, { full_name: string; avatar_url: string | null }>,
    todayKey: string,
    assignedShiftByUser: ReadonlyMap<string, ShiftSchedule>
  ) => {
    const userRecords = new Map<string, AttendanceRecord[]>();

    records.forEach((record) => {
      const existing = userRecords.get(record.user_id) || [];
      existing.push(record);
      userRecords.set(record.user_id, existing);
    });

    const employeeStatuses: EmployeeStatus[] = [];
    const newLateIds = new Set<string>();
    const nowMs = Date.now();
    const seenUserIds = new Set<string>();

    userRecords.forEach((allUserRecs, userId) => {
      const { openEntry } = pairAttendanceSessions(allUserRecs, 16, nowMs);
      const todayRecs = allUserRecs.filter((r) => toOrgDateKey(r.recorded_at) === todayKey);

      if (todayRecs.length === 0 && !openEntry) {
        return;
      }

      seenUserIds.add(userId);
      const relevantRecs = todayRecs.length > 0 ? todayRecs : openEntry ? [openEntry] : [];
      relevantRecs.sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());

      const firstEntry = relevantRecs.find((r) => r.record_type === "entrada") ?? openEntry ?? undefined;
      const lastExit = relevantRecs.filter((r) => r.record_type === "salida").pop();
      const employeeSchedule = resolveEmployeeSchedule(userId, assignedShiftByUser, scheduleConfig);

      let status: "presente" | "tarde" | "finalizado" | "ausente" = "ausente";

      if (firstEntry) {
        if (!openEntry && lastExit) {
          status = "finalizado";
        } else if (isLateForSchedule(firstEntry.recorded_at, employeeSchedule)) {
          status = "tarde";
          newLateIds.add(userId);
        } else {
          status = "presente";
        }
      }

      const profileName =
        firstEntry?.profiles?.full_name ||
        allMembersMap.get(userId)?.full_name ||
        `Usuario ${userId.slice(0, 8)}`;
      const locationName = firstEntry?.locations?.name || "Sin ubicación";

      employeeStatuses.push({
        id: userId,
        user_id: userId,
        name: profileName,
        avatar: firstEntry?.profiles?.avatar_url || allMembersMap.get(userId)?.avatar_url || null,
        entryTime: firstEntry ? formatTime(firstEntry.recorded_at) : null,
        exitTime: lastExit ? formatTime(lastExit.recorded_at) : null,
        status,
        location: locationName,
      });
    });

    // Add absent org members (those with no records today and no open overnight shift)
    allMembersMap.forEach((profile, memberId) => {
      if (!seenUserIds.has(memberId)) {
        employeeStatuses.push({
          id: memberId,
          user_id: memberId,
          name: profile.full_name,
          avatar: profile.avatar_url,
          entryTime: null,
          exitTime: null,
          status: "ausente",
          location: "—",
        });
      }
    });

    // Late arrival notifications (skip first load)
    if (!isInitialLoadRef.current) {
      newLateIds.forEach((id) => {
        if (!previousLateIdsRef.current.has(id)) {
          const emp = employeeStatuses.find((e) => e.id === id);
          if (emp) {
            toast({
              title: "Llegada tarde detectada",
              description: `${emp.name} llegó tarde a las ${emp.entryTime}`,
              variant: "destructive",
            });
          }
        }
      });
    }
    isInitialLoadRef.current = false;
    previousLateIdsRef.current = newLateIds;

    setEmployees(employeeStatuses);
  };

  useEffect(() => {
    if (qrDialogOpen && !qrValue) {
      generateQR();
    }
  }, [qrDialogOpen]);

  useEffect(() => {
    if (!qrDialogOpen || !qrValue) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          generateQR();
          return 300;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [qrDialogOpen, qrValue]);

  const generateQR = async () => {
    if (!locationId || !user) return;
    const {data,error} = await supabase.functions.invoke("generate-secure-qr",{body:{location_id:locationId,duration_seconds:300}});
    if(error || !data?.qr_code) { toast({title:"No se pudo generar el QR",description:"Verificá la ubicación y tus permisos.",variant:"destructive"}); return; }
    setQrValue(data.qr_code);
    setTimeLeft(data.expires_in_seconds);

  };

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const presentCount = employees.filter((e) => e.status === "presente").length;
  const lateCount = employees.filter((e) => e.status === "tarde").length;
  const finishedCount = employees.filter((e) => e.status === "finalizado").length;
  const absentCount = employees.filter((e) => e.status === "ausente").length;
  const totalCount = employees.length;

  const filteredEmployees = useMemo(() => {
    if (statusFilter === "todos") return employees;
    return employees.filter((e) => e.status === statusFilter);
  }, [employees, statusFilter]);

  const handleQuickCloseForgottenExit = async (item: { user_id: string; name: string; location_id: string }) => {
    setClosingUserId(item.user_id);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from("attendance_records").insert({
        user_id: item.user_id,
        location_id: item.location_id,
        record_type: "salida",
        recorded_at: nowIso,
      });
      if (error) throw error;
      toast({
        title: "Salida cerrada",
        description: `Se registró la salida pendiente de ${item.name}.`,
      });
      fetchTodayAttendance();
    } catch {
      toast({
        title: "Error",
        description: "No se pudo cerrar la salida pendiente.",
        variant: "destructive",
      });
    } finally {
      setClosingUserId(null);
    }
  };

  const pieData = useMemo(() => {
    const data = [
      { name: "En Horario", value: presentCount, key: "presente" },
      { name: "Tarde", value: lateCount, key: "tarde" },
      { name: "Ausente", value: absentCount, key: "ausente" },
      { name: "Finalizado", value: finishedCount, key: "finalizado" },
    ].filter((d) => d.value > 0);
    return data;
  }, [presentCount, lateCount, absentCount, finishedCount]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Panel de administración — Nomia" description="Gestioná empleados, asistencia y configuración de tu organización." path="/admin" noindex />
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 min-h-16 py-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="icon" className="lg:hidden">
              <Link to={ROUTES.PANEL} aria-label="Volver">
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </Button>
            <div>
              <h1 className="font-bold text-lg">En vivo</h1>
              <p className="text-xs text-muted-foreground hidden sm:block">Quién está hoy y qué falta resolver</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button variant="outline" size="icon" className="sm:hidden" onClick={() => openManualDialog()} aria-label="Registro Manual">
              <ClipboardPen className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => openManualDialog()}>
              <ClipboardPen className="w-4 h-4 mr-2" />
              Registro Manual
            </Button>
            <Link to={ROUTES.ADMIN_REPORTES}>
              <Button variant="outline" size="icon" className="sm:hidden" aria-label="Reportes">
                <BarChart3 className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="sm" className="hidden sm:inline-flex">
                <BarChart3 className="w-4 h-4 mr-2" />
                Reportes
              </Button>
            </Link>
            <Button variant="outline" size="icon" className="h-9 w-9 sm:h-9 sm:w-9" onClick={fetchTodayAttendance} disabled={isLoadingData} aria-label="Actualizar">
              <RefreshCw className={`w-4 h-4 ${isLoadingData ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8">
        {loadFailed && <ErrorState message="No se pudo cargar la asistencia de hoy. Lo que ves puede estar desactualizado." onRetry={fetchTodayAttendance} />}
        {/* Quick Navigation */}
        <div className="flex flex-wrap gap-2 lg:hidden">
          <Link to={ROUTES.ADMIN_EMPLEADOS}>
            <Button variant="outline" size="sm" className="gap-2">
              <Users className="w-4 h-4 text-primary" />
              Empleados
            </Button>
          </Link>
        </div>

        <StatusCards
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          presentCount={presentCount}
          lateCount={lateCount}
          absentCount={absentCount}
          finishedCount={finishedCount}
        />

        <BranchStatus
          locations={locations}
          branchOpeningMap={branchOpeningMap}
        />

        <ForgottenExits
          openOver12h={openOver12h}
          closingUserId={closingUserId}
          handleQuickCloseForgottenExit={handleQuickCloseForgottenExit}
        />

        <AttendanceChart
          totalCount={totalCount}
          pieData={pieData}
          presentCount={presentCount}
          lateCount={lateCount}
          absentCount={absentCount}
          finishedCount={finishedCount}
        />

        <LiveMonitor
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          isLoadingData={isLoadingData}
          filteredEmployees={filteredEmployees}
          openManualDialog={openManualDialog}
          totalCount={totalCount}
          presentCount={presentCount}
          lateCount={lateCount}
          absentCount={absentCount}
          finishedCount={finishedCount}
        />
        <AuditLog
          auditEvents={auditEvents}
        />

        <ManualRecordDialog
          manualDialogOpen={manualDialogOpen}
          setManualDialogOpen={setManualDialogOpen}
          allOrgs={allOrgs}
          manualOrgFilter={manualOrgFilter}
          setManualOrgFilter={setManualOrgFilter}
          manualUserId={manualUserId}
          setManualUserId={setManualUserId}
          filteredManualEmployees={filteredManualEmployees}
          manualRecordType={manualRecordType}
          setManualRecordType={setManualRecordType}
          manualDate={manualDate}
          setManualDate={setManualDate}
          manualTime={manualTime}
          setManualTime={setManualTime}
          locations={locations}
          manualLocationId={manualLocationId}
          setManualLocationId={setManualLocationId}
          handleManualRecord={handleManualRecord}
          isSubmittingManual={isSubmittingManual}
          manualError={manualError}
        />
      </main>
    </div>
  );
};

export default Admin;