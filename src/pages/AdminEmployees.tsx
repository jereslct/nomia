import { ErrorState } from "@/components/ErrorState";
import { ConfirmDialog, type Confirmation } from "@/components/ConfirmDialog";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Seo } from "@/components/Seo";
import { EmployeesTabs } from "@/components/EmployeesTabs";
import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArrowLeft, UserPlus, Users, Mail, Loader2, Check, Clock, X, Building2, Plus, ChevronRight, Trash2, Phone, Search, ChevronLeft, Filter, Upload, MoreHorizontal, RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  getOrgDayBoundsUtc,
  isEntryOnTime,
  parseWorkShiftToSchedule,
  resolveEmployeeSchedule,
  type ShiftSchedule,
} from "@/lib/attendanceTime";
import { BulkInviteDialog } from "./admin-employees/BulkInviteDialog";
import { CreateEmployeeDialog } from "./admin-employees/CreateEmployeeDialog";
import { CreateOrgDialog } from "./admin-employees/CreateOrgDialog";
import { InviteDialog } from "./admin-employees/InviteDialog";
import { MemberStats } from "./admin-employees/MemberStats";
import { MembersTable } from "./admin-employees/MembersTable";
import { OrganizationPicker } from "./admin-employees/OrganizationPicker";
import type { Organization, OrganizationMember } from "./admin-employees/shared";

const AdminEmployees = () => {
  const navigate = useNavigate();
  const { user, profile, isAdmin, loading } = useAuth();
  const { toast } = useToast();
  
  // Organizations state
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [isLoadingOrgs, setIsLoadingOrgs] = useState(true);
  const [orgDialogOpen, setOrgDialogOpen] = useState(false);

  // Members state
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [allMembers, setAllMembers] = useState<OrganizationMember[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isLoadingAllMembers, setIsLoadingAllMembers] = useState(false);
  const [membersFailed, setMembersFailed] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [showAllEmployees, setShowAllEmployees] = useState(false);

  // Search, filter & pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [invitationFilter, setInvitationFilter] = useState<"all" | "accepted" | "pending" | "rejected">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  // Bulk operations
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkReinviting, setIsBulkReinviting] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate(ROUTES.PANEL);
    }
  }, [user, isAdmin, loading, navigate]);

  useEffect(() => {
    if (user && isAdmin) {
      fetchOrganizations();
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (selectedOrg) {
      fetchMembers(selectedOrg.id);
    } else {
      setMembers([]);
    }
  }, [selectedOrg]);

  useEffect(() => {
    if (user && isAdmin && showAllEmployees) {
      fetchAllMembers();
    }
  }, [user, isAdmin, showAllEmployees]);

  const fetchOrganizations = async () => {
    if (!user) return;

    try {
      setIsLoadingOrgs(true);
      
      // Get organizations owned by this admin
      const { data: orgs, error } = await supabase
        .from("organizations")
        .select("id, name, created_at, owner_id")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Get member counts for each organization
      const orgsWithCounts = await Promise.all(
        (orgs || []).map(async (org) => {
          const { count } = await supabase
            .from("organization_members")
            .select("*", { count: "exact", head: true })
            .eq("organization_id", org.id);
          
          return { ...org, member_count: count || 0 };
        })
      );

      setOrganizations(orgsWithCounts);
      
      // Auto-select first org if available
      if (orgsWithCounts.length > 0 && !selectedOrg) {
        setSelectedOrg(orgsWithCounts[0]);
      }
    } catch (error) {
      console.error("Error fetching organizations:", error);
    } finally {
      setIsLoadingOrgs(false);
    }
  };

  const fetchMembers = async (orgId: string) => {
    try {
      setIsLoadingMembers(true);
      setMembersFailed(false);

      const { data: membersData, error } = await supabase
        .from("organization_members")
        .select("*")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch profiles for accepted members
      const acceptedUserIds = membersData
        ?.filter((m) => m.user_id && m.status === "accepted")
        .map((m) => m.user_id) as string[];

      const profilesMap = new Map<string, { full_name: string; avatar_url: string | null; phone_number: string | null }>();

      if (acceptedUserIds?.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, full_name, avatar_url, phone_number")
          .in("user_id", acceptedUserIds);

        profiles?.forEach((p) => {
          profilesMap.set(p.user_id, { full_name: p.full_name, avatar_url: p.avatar_url, phone_number: p.phone_number });
        });
      }

      // Fetch today's attendance in org timezone to determine entry status
      const { startUtcIso, endUtcIso } = getOrgDayBoundsUtc();
      const entryStatusMap = new Map<string, "a_tiempo" | "tarde" | "ausente">();

      const fallbackSchedule: ShiftSchedule = {
        entryHour: 9,
        entryMinute: 0,
        exitHour: 18,
        exitMinute: 0,
        entryToleranceMinutes: 15,
        exitToleranceMinutes: 60,
      };

      const [{ data: orgShifts }, { data: assignments }] = await Promise.all([
        supabase
          .from("work_shifts")
          .select("id, start_time, end_time, entry_grace_minutes, exit_grace_minutes, is_default")
          .eq("organization_id", orgId),
        supabase
          .from("employee_assignments")
          .select("user_id, shift_id")
          .eq("organization_id", orgId)
          .not("shift_id", "is", null),
      ]);

      const shiftById = new Map<string, ShiftSchedule>();
      let defaultSchedule = fallbackSchedule;
      orgShifts?.forEach((s) => {
        const parsed = parseWorkShiftToSchedule(s);
        shiftById.set(s.id, parsed);
        if (s.is_default) defaultSchedule = parsed;
      });

      const assignedShiftByUser = new Map<string, ShiftSchedule>();
      assignments?.forEach((a) => {
        if (a.shift_id) {
          const schedule = shiftById.get(a.shift_id);
          if (schedule) assignedShiftByUser.set(a.user_id, schedule);
        }
      });

      if (acceptedUserIds?.length > 0) {
        const { data: attendanceRecords } = await supabase
          .from("attendance_records")
          .select("user_id, record_type, recorded_at")
          .in("user_id", acceptedUserIds)
          .gte("recorded_at", startUtcIso)
          .lte("recorded_at", endUtcIso)
          .order("recorded_at", { ascending: true });

        // For each user, find their first "entrada" and compare with their assigned shift
        const userFirstEntry = new Map<string, string>();
        attendanceRecords?.forEach((r) => {
          if (r.record_type === "entrada" && !userFirstEntry.has(r.user_id)) {
            userFirstEntry.set(r.user_id, r.recorded_at);
          }
        });

        acceptedUserIds.forEach((userId) => {
          const firstEntry = userFirstEntry.get(userId);
          if (!firstEntry) {
            entryStatusMap.set(userId, "ausente");
          } else {
            const schedule = resolveEmployeeSchedule(userId, assignedShiftByUser, defaultSchedule);
            entryStatusMap.set(userId, isEntryOnTime(firstEntry, schedule) ? "a_tiempo" : "tarde");
          }
        });
      }

      const membersWithProfiles: OrganizationMember[] = (membersData || []).map((m) => ({
        ...m,
        status: m.status as "pending" | "accepted" | "rejected",
        profile: m.user_id ? profilesMap.get(m.user_id) : null,
        entryStatus: m.user_id ? entryStatusMap.get(m.user_id) ?? null : null,
      }));

      setMembers(membersWithProfiles);
    } catch (error) {
      console.error("Error fetching members:", error);
      setMembersFailed(true);
    } finally {
      setIsLoadingMembers(false);
    }
  };

  const fetchAllMembers = async () => {
    if (!user) return;

    try {
      setIsLoadingAllMembers(true);
      setMembersFailed(false);

      // Get all organizations
      const { data: orgs } = await supabase
        .from("organizations")
        .select("id, name")
        ;

      if (!orgs || orgs.length === 0) {
        setAllMembers([]);
        return;
      }

      const orgMap = new Map<string, string>();
      orgs.forEach((o) => orgMap.set(o.id, o.name));

      // Get all members from all organizations
      const { data: membersData, error } = await supabase
        .from("organization_members")
        .select("*")
        .in("organization_id", orgs.map((o) => o.id))
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch profiles for accepted members
      const acceptedUserIds = membersData
        ?.filter((m) => m.user_id && m.status === "accepted")
        .map((m) => m.user_id) as string[];

      const profilesMap = new Map<string, { full_name: string; avatar_url: string | null; phone_number: string | null }>();

      if (acceptedUserIds?.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, full_name, avatar_url, phone_number")
          .in("user_id", acceptedUserIds);

        profiles?.forEach((p) => {
          profilesMap.set(p.user_id, { full_name: p.full_name, avatar_url: p.avatar_url, phone_number: p.phone_number });
        });
      }

      // Fetch today's attendance in org timezone to determine entry status
      const { startUtcIso, endUtcIso } = getOrgDayBoundsUtc();
      const entryStatusMap = new Map<string, "a_tiempo" | "tarde" | "ausente">();

      const fallbackSchedule: ShiftSchedule = {
        entryHour: 9,
        entryMinute: 0,
        exitHour: 18,
        exitMinute: 0,
        entryToleranceMinutes: 15,
        exitToleranceMinutes: 60,
      };

      // Fetch all shifts and assignments for all orgs
      const orgIds = orgs.map((o) => o.id);
      const [{ data: shiftsData }, { data: assignmentsData }] = await Promise.all([
        supabase
          .from("work_shifts")
          .select("id, organization_id, start_time, end_time, entry_grace_minutes, exit_grace_minutes, is_default")
          .in("organization_id", orgIds),
        supabase
          .from("employee_assignments")
          .select("user_id, organization_id, shift_id")
          .in("organization_id", orgIds)
          .not("shift_id", "is", null),
      ]);

      const defaultShiftByOrg = new Map<string, ShiftSchedule>();
      const shiftById = new Map<string, ShiftSchedule>();
      shiftsData?.forEach((s) => {
        const parsed = parseWorkShiftToSchedule(s);
        shiftById.set(s.id, parsed);
        if (s.is_default) defaultShiftByOrg.set(s.organization_id, parsed);
      });

      const assignedShiftByUser = new Map<string, ShiftSchedule>();
      assignmentsData?.forEach((a) => {
        if (a.shift_id) {
          const schedule = shiftById.get(a.shift_id);
          if (schedule) assignedShiftByUser.set(a.user_id, schedule);
        }
      });

      if (acceptedUserIds?.length > 0) {
        const { data: attendanceRecords } = await supabase
          .from("attendance_records")
          .select("user_id, record_type, recorded_at")
          .in("user_id", acceptedUserIds)
          .gte("recorded_at", startUtcIso)
          .lte("recorded_at", endUtcIso)
          .order("recorded_at", { ascending: true });

        const userFirstEntry = new Map<string, string>();
        attendanceRecords?.forEach((r) => {
          if (r.record_type === "entrada" && !userFirstEntry.has(r.user_id)) {
            userFirstEntry.set(r.user_id, r.recorded_at);
          }
        });

        // Map user to their org
        const userOrgMap = new Map<string, string>();
        membersData?.forEach((m) => {
          if (m.user_id) userOrgMap.set(m.user_id, m.organization_id);
        });

        acceptedUserIds.forEach((userId) => {
          const firstEntry = userFirstEntry.get(userId);
          if (!firstEntry) {
            entryStatusMap.set(userId, "ausente");
          } else {
            const orgIdForUser = userOrgMap.get(userId);
            const orgDefault = (orgIdForUser && defaultShiftByOrg.get(orgIdForUser)) || fallbackSchedule;
            const schedule = resolveEmployeeSchedule(userId, assignedShiftByUser, orgDefault);
            entryStatusMap.set(userId, isEntryOnTime(firstEntry, schedule) ? "a_tiempo" : "tarde");
          }
        });
      }

      const membersWithProfiles: OrganizationMember[] = (membersData || []).map((m) => ({
        ...m,
        status: m.status as "pending" | "accepted" | "rejected",
        organization_name: orgMap.get(m.organization_id) || "Desconocida",
        profile: m.user_id ? profilesMap.get(m.user_id) : null,
        entryStatus: m.user_id ? entryStatusMap.get(m.user_id) ?? null : null,
      }));

      setAllMembers(membersWithProfiles);
    } catch (error) {
      console.error("Error fetching all members:", error);
      setMembersFailed(true);
    } finally {
      setIsLoadingAllMembers(false);
    }
  };


  const handleRemoveMember = async (memberId: string) => {
    if (!selectedOrg) return;

    try {
      const { error } = await supabase
        .from("organization_members")
        .delete()
        .eq("id", memberId);

      if (error) throw error;

      toast({
        title: "Miembro eliminado",
        description: "El empleado ha sido removido de la organización.",
      });

      setMembers(members.filter((m) => m.id !== memberId));
      
      // Update member count
      setOrganizations(orgs => 
        orgs.map(o => o.id === selectedOrg.id 
          ? { ...o, member_count: Math.max((o.member_count || 1) - 1, 0) } 
          : o
        )
      );
    } catch (error) {
      console.error("Error removing member:", error);
      toast({
        title: "Error",
        description: "No se pudo eliminar el miembro.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteOrg = (orgId: string, orgName: string) => {
    setConfirmation({
      title: `¿Eliminar "${orgName}"?`,
      description: "Esta acción elimina también todos los empleados asociados y no se puede deshacer.",
      action: () => deleteOrg(orgId, orgName),
    });
  };

  const deleteOrg = async (orgId: string, orgName: string) => {
    try {
      // First delete all members of the organization
      await supabase
        .from("organization_members")
        .delete()
        .eq("organization_id", orgId);

      // Then delete the organization
      const { error } = await supabase
        .from("organizations")
        .delete()
        .eq("id", orgId);

      if (error) throw error;

      toast({
        title: "Organización eliminada",
        description: `"${orgName}" ha sido eliminada exitosamente.`,
      });

      // Update local state
      setOrganizations(orgs => orgs.filter(o => o.id !== orgId));
      
      // Reset selection if deleted org was selected
      if (selectedOrg?.id === orgId) {
        setSelectedOrg(null);
        setShowAllEmployees(true);
      }
    } catch (error) {
      console.error("Error deleting organization:", error);
      toast({
        title: "Error",
        description: "No se pudo eliminar la organización.",
        variant: "destructive",
      });
    }
  };

  const toggleMemberSelection = (id: string) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (membersList: OrganizationMember[]) => {
    if (selectedMemberIds.size === membersList.length) {
      setSelectedMemberIds(new Set());
    } else {
      setSelectedMemberIds(new Set(membersList.map((m) => m.id)));
    }
  };


  const handleBulkDelete = () => {
    if (selectedMemberIds.size === 0) return;
    setConfirmation({
      title: `¿Eliminar ${selectedMemberIds.size} miembro(s)?`,
      description: "Esta acción no se puede deshacer.",
      action: deleteSelected,
    });
  };

  const deleteSelected = async () => {
    setIsBulkDeleting(true);
    const ids = Array.from(selectedMemberIds);
    const { error } = await supabase.from("organization_members").delete().in("id", ids);
    if (error) {
      toast({ title: "Error", description: "No se pudieron eliminar algunos miembros.", variant: "destructive" });
    } else {
      toast({ title: "Miembros eliminados", description: `${ids.length} miembro(s) eliminados correctamente.` });
      setMembers((prev) => prev.filter((m) => !selectedMemberIds.has(m.id)));
      setAllMembers((prev) => prev.filter((m) => !selectedMemberIds.has(m.id)));
      setSelectedMemberIds(new Set());
      fetchOrganizations();
    }
    setIsBulkDeleting(false);
  };

  const handleBulkReinvite = async () => {
    const pendingSelected = (showAllEmployees ? allMembers : members).filter(
      (m) => selectedMemberIds.has(m.id) && m.status === "pending"
    );
    if (pendingSelected.length === 0) {
      toast({ title: "Sin pendientes", description: "Seleccioná miembros con estado pendiente para reenviar.", variant: "destructive" });
      return;
    }
    setIsBulkReinviting(true);
    let sent = 0;
    for (const member of pendingSelected) {
      const orgName = member.organization_name || selectedOrg?.name || "";
      try {
        const {error} = await supabase.functions.invoke("send-invitation-email", {
          body: { invitation_id: member.id },
        });
        if (!error) sent++;
      } catch { /* non-critical */ }
    }
    toast({ title: "Reenvío completado", description: `${sent} invitación(es) reenviadas.` });
    setIsBulkReinviting(false);
    setSelectedMemberIds(new Set());
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, invitationFilter, selectedOrg, showAllEmployees]);

  const filterMembers = (list: OrganizationMember[]) => {
    let filtered = list;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.invited_email.toLowerCase().includes(q) ||
          (m.profile?.full_name || "").toLowerCase().includes(q) ||
          (m.profile?.phone_number || "").includes(q)
      );
    }
    if (invitationFilter !== "all") {
      filtered = filtered.filter((m) => m.status === invitationFilter);
    }
    return filtered;
  };

  const filteredMembers = useMemo(() => filterMembers(showAllEmployees ? allMembers : members), [members, allMembers, searchQuery, invitationFilter, showAllEmployees]);
  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const paginatedMembers = useMemo(() => filteredMembers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [filteredMembers, currentPage]);

  const activeMembers = members.filter((m) => m.status === "accepted").length;
  const pendingMembers = members.filter((m) => m.status === "pending").length;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Empleados — Nomia" description="Administrá los empleados, altas y roles de tu organización." path="/admin/empleados" noindex />
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button asChild variant="ghost" size="icon" className="lg:hidden">
              <Link to={ROUTES.PANEL} aria-label="Volver">
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </Button>
            <div>
              <h1 className="font-bold text-lg">Empleados</h1>
              <p className="text-xs text-muted-foreground">Altas, legajos y gestión del personal</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8">
        <EmployeesTabs />
        {/* Organizations Section */}
        <Card className="glass-card">
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Organizaciones
              </CardTitle>
              <CardDescription>Seleccioná una organización para ver sus empleados</CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
            <CreateEmployeeDialog
              organizations={organizations}
              selectedOrgId={selectedOrg?.id}
              onCreated={(orgId) => {
                fetchOrganizations();
                if (selectedOrg?.id === orgId) fetchMembers(orgId);
                if (showAllEmployees) fetchAllMembers();
              }}
            />
            <CreateOrgDialog
              open={orgDialogOpen}
              onOpenChange={setOrgDialogOpen}
              userId={user?.id}
              onCreated={(org) => { setOrganizations([org, ...organizations]); setSelectedOrg(org); }}
            />
            </div>
          </CardHeader>
          <CardContent>
            <OrganizationPicker
              organizations={organizations}
              isLoadingOrgs={isLoadingOrgs}
              selectedOrgId={selectedOrg?.id}
              showAllEmployees={showAllEmployees}
              userId={user?.id}
              onSelectAll={() => { setShowAllEmployees(true); setSelectedOrg(null); }}
              onSelect={(org) => { setSelectedOrg(org); setShowAllEmployees(false); }}
              onDelete={handleDeleteOrg}
              onCreate={() => setOrgDialogOpen(true)}
            />
          </CardContent>
        </Card>

        {/* Search & Filter Bar */}
        {(showAllEmployees || selectedOrg) && (
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, email o teléfono..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar empleados"
              />
            </div>
            <Select value={invitationFilter} onValueChange={(v) => setInvitationFilter(v as typeof invitationFilter)}>
              <SelectTrigger aria-label="Filtrar por estado de invitación" className="w-full sm:w-[200px]">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Filtrar por estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="accepted">Aceptados</SelectItem>
                <SelectItem value="pending">Pendientes</SelectItem>
                <SelectItem value="rejected">Rechazados</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Bulk Actions Bar */}
        {selectedMemberIds.size > 0 && (
          <div className="flex items-center gap-3 p-3 bg-primary/5 rounded-lg border border-primary/20">
            <span className="text-sm font-medium">{selectedMemberIds.size} seleccionado(s)</span>
            <div className="flex-1" />
            <Button variant="outline" size="sm" onClick={handleBulkReinvite} disabled={isBulkReinviting}>
              {isBulkReinviting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Reenviar invitaciones
            </Button>
            <Button variant="destructive" size="sm" onClick={handleBulkDelete} disabled={isBulkDeleting}>
              {isBulkDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Eliminar
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedMemberIds(new Set())} aria-label="Cerrar">
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* All Employees Section */}
        {showAllEmployees && (
          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Todos los Empleados
              </CardTitle>
              <CardDescription>
                Empleados de todas tus organizaciones ({filteredMembers.length} de {allMembers.length} total)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {membersFailed ? (
                <ErrorState message="No se pudo cargar la lista de empleados." onRetry={fetchAllMembers} />
              ) : isLoadingAllMembers ? (
                <ListSkeleton />
              ) : allMembers.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No hay empleados en ninguna organización</p>
                </div>
              ) : paginatedMembers.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No se encontraron resultados</p>
                  <p className="text-sm">Probá con otros términos de búsqueda</p>
                </div>
              ) : (
                <MembersTable
                  paginatedMembers={paginatedMembers}
                  selectedMemberIds={selectedMemberIds}
                  onToggle={toggleMemberSelection}
                  onToggleAll={toggleSelectAll}
                  currentPage={currentPage}
                  setCurrentPage={setCurrentPage}
                  totalPages={totalPages}
                  total={filteredMembers.length}
                  PAGE_SIZE={PAGE_SIZE}
                  showOrganization
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* Members Section - Only show when org is selected */}
        {selectedOrg && (
          <>
            {/* Stats Cards */}
            <MemberStats activeMembers={activeMembers} pendingMembers={pendingMembers} />

            {/* Members Table */}
            <Card className="glass-card">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2">
                    <Users className="w-5 h-5 shrink-0" />
                    <span className="truncate">Empleados de {selectedOrg.name}</span>
                  </CardTitle>
                  <CardDescription>Lista de empleados e invitaciones</CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                <BulkInviteDialog selectedOrg={selectedOrg} userId={user?.id} onDone={() => { fetchMembers(selectedOrg.id); fetchOrganizations(); }} />
                <InviteDialog
                  open={inviteDialogOpen}
                  onOpenChange={setInviteDialogOpen}
                  selectedOrg={selectedOrg}
                  userId={user?.id}
                  onInvited={() => {
                    fetchMembers(selectedOrg.id);
                    setOrganizations((orgs) => orgs.map((o) => (o.id === selectedOrg.id ? { ...o, member_count: (o.member_count || 0) + 1 } : o)));
                  }}
                />
                </div>
              </CardHeader>
              <CardContent>
                {membersFailed ? (
                  <ErrorState message="No se pudo cargar la lista de empleados." onRetry={() => fetchMembers(selectedOrg.id)} />
                ) : isLoadingMembers ? (
                  <ListSkeleton />
                ) : members.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No hay empleados en esta organización</p>
                    <p className="text-sm">Invitá a tu primer empleado para comenzar</p>
                    <Button 
                      variant="outline" 
                      className="mt-4"
                      onClick={() => setInviteDialogOpen(true)}
                    >
                      <UserPlus className="w-4 h-4" />
                      Invitar Empleado
                    </Button>
                  </div>
                ) : paginatedMembers.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No se encontraron resultados</p>
                    <p className="text-sm">Probá con otros términos de búsqueda</p>
                  </div>
                ) : (
                  <MembersTable
                    paginatedMembers={paginatedMembers}
                    selectedMemberIds={selectedMemberIds}
                    onToggle={toggleMemberSelection}
                    onToggleAll={toggleSelectAll}
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    totalPages={totalPages}
                    total={filteredMembers.length}
                    PAGE_SIZE={PAGE_SIZE}
                    onRemove={handleRemoveMember}
                  />
                )}
              </CardContent>
            </Card>
          </>
        )}
        <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      </main>
    </div>
  );
};

export default AdminEmployees;