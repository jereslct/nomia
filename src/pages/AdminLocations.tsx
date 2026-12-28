import { FieldError, fieldA11y } from "@/components/FieldError";
import { Seo } from "@/components/Seo";
import { useState, useEffect } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, MapPin, Plus, Loader2, Building2, ChevronRight, Pencil, Trash2, ToggleLeft, ToggleRight, Printer } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildStaticPosterPayload } from "@/lib/geofence";
import QRCode from "react-qr-code";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getOrgDayBoundsUtc } from "@/lib/attendanceTime";
import { z } from "zod";

interface Organization {
  id: string;
  name: string;
  created_at: string;
}

interface Location {
  id: string;
  name: string;
  address: string | null;
  is_active: boolean;
  organization_id: string | null;
  created_at: string;
  created_by: string;
  qr_count?: number;
  attendance_count?: number;
  verification_mode?: "dynamic_qr" | "static_qr_gps_selfie" | "hybrid";
  geofence_radius_meters?: number;
  static_poster_token?: string | null;
}

const locationNameSchema = z.string().min(2, "El nombre debe tener al menos 2 caracteres").max(100);
const locationAddressSchema = z.string().max(200).optional();

const AdminLocations = () => {
  const navigate = useNavigate();
  const { user, isAdmin, loading } = useAuth();
  const { toast } = useToast();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [isLoadingOrgs, setIsLoadingOrgs] = useState(true);

  const [locations, setLocations] = useState<Location[]>([]);
  const [isLoadingLocations, setIsLoadingLocations] = useState(false);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [formName, setFormName] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [nameError, setNameError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [deletingLocation, setDeletingLocation] = useState<Location | null>(null);
  const [posterLocation, setPosterLocation] = useState<{ location: Location; payload: string } | null>(null);
  const [branchMode, setBranchMode] = useState<"dynamic_qr" | "static_qr_gps_selfie" | "hybrid">("dynamic_qr");
  const [branchRadius, setBranchRadius] = useState("100");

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
      fetchLocations(selectedOrg.id);
    } else {
      setLocations([]);
    }
  }, [selectedOrg]);

  const fetchOrganizations = async () => {
    if (!user) return;

    try {
      setIsLoadingOrgs(true);

      const { data: orgs, error } = await supabase
        .from("organizations")
        .select("id, name, created_at")
        .order("created_at", { ascending: false });

      if (error) throw error;

      setOrganizations(orgs || []);

      if ((orgs || []).length > 0 && !selectedOrg) {
        setSelectedOrg(orgs![0]);
      }
    } catch (error) {
      console.error("Error fetching organizations:", error);
    } finally {
      setIsLoadingOrgs(false);
    }
  };

  const fetchLocations = async (orgId: string) => {
    if (!user) return;

    try {
      setIsLoadingLocations(true);

      const { data: locs, error } = await supabase
        .from("locations")
        .select("id, name, address, is_active, organization_id, created_at, created_by")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const locationIds = (locs || []).map((l) => l.id);

      const qrCountMap = new Map<string, number>();
      const attendanceCountMap = new Map<string, number>();

      if (locationIds.length > 0) {
        const { data: qrCounts } = await supabase
          .from("qr_codes")
          .select("location_id")
          .in("location_id", locationIds);

        qrCounts?.forEach((qr) => {
          qrCountMap.set(qr.location_id, (qrCountMap.get(qr.location_id) || 0) + 1);
        });

        const { startUtcIso } = getOrgDayBoundsUtc();
        const { data: attendanceCounts } = await supabase
          .from("attendance_records")
          .select("location_id")
          .in("location_id", locationIds)
          .gte("recorded_at", startUtcIso);

        attendanceCounts?.forEach((a) => {
          attendanceCountMap.set(a.location_id, (attendanceCountMap.get(a.location_id) || 0) + 1);
        });
      }

      const locsWithStats: Location[] = (locs || []).map((l) => ({
        ...l,
        qr_count: qrCountMap.get(l.id) || 0,
        attendance_count: attendanceCountMap.get(l.id) || 0,
      }));

      setLocations(locsWithStats);
    } catch (error) {
      console.error("Error fetching locations:", error);
    } finally {
      setIsLoadingLocations(false);
    }
  };

  const resetForm = () => {
    setFormName("");
    setFormAddress("");
    setNameError("");
  };

  const handleCreateLocation = async () => {
    if (!user || !selectedOrg) return;

    const nameResult = locationNameSchema.safeParse(formName.trim());
    if (!nameResult.success) {
      setNameError(nameResult.error.issues[0].message);
      return;
    }
    setNameError("");
    setIsSaving(true);

    try {
      const { error } = await supabase.from("locations").insert({
        name: formName.trim(),
        address: formAddress.trim() || null,
        created_by: user.id,
        organization_id: selectedOrg.id,
      });

      if (error) throw error;

      toast({
        title: "Ubicación creada",
        description: `"${formName.trim()}" fue agregada correctamente.`,
      });

      resetForm();
      setCreateDialogOpen(false);
      fetchLocations(selectedOrg.id);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo crear la ubicación.";
      console.error("Error creating location:", error);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const openPosterDialog = (loc: Location) => {
    const token = loc.static_poster_token || crypto.randomUUID().replace(/-/g, "");
    const payload = buildStaticPosterPayload(loc.id, token);
    setPosterLocation({ location: loc, payload });
  };

  const openEditDialog = (location: Location) => {
    setEditingLocation(location);
    setFormName(location.name);
    setFormAddress(location.address || "");
    setBranchMode(location.verification_mode || "dynamic_qr");
    setBranchRadius(String(location.geofence_radius_meters || 100));
    setNameError("");
    setEditDialogOpen(true);
  };

  const handleEditLocation = async () => {
    if (!editingLocation || !selectedOrg) return;

    const nameResult = locationNameSchema.safeParse(formName.trim());
    if (!nameResult.success) {
      setNameError(nameResult.error.issues[0].message);
      return;
    }
    setNameError("");
    setIsSaving(true);

    try {
      const { error } = await supabase
        .from("locations")
        .update({
          name: formName.trim(),
          address: formAddress.trim() || null,
        })
        .eq("id", editingLocation.id);

      if (error) throw error;

      toast({
        title: "Ubicación actualizada",
        description: `"${formName.trim()}" fue actualizada correctamente.`,
      });

      resetForm();
      setEditDialogOpen(false);
      setEditingLocation(null);
      fetchLocations(selectedOrg.id);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo actualizar la ubicación.";
      console.error("Error updating location:", error);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (location: Location) => {
    if (!selectedOrg) return;

    try {
      const { error } = await supabase
        .from("locations")
        .update({ is_active: !location.is_active })
        .eq("id", location.id);

      if (error) throw error;

      toast({
        title: location.is_active ? "Ubicación desactivada" : "Ubicación activada",
        description: `"${location.name}" fue ${location.is_active ? "desactivada" : "activada"}.`,
      });

      fetchLocations(selectedOrg.id);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo cambiar el estado.";
      console.error("Error toggling location:", error);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteLocation = async () => {
    if (!deletingLocation || !selectedOrg) return;

    setIsSaving(true);

    try {
      const { error } = await supabase
        .from("locations")
        .delete()
        .eq("id", deletingLocation.id);

      if (error) throw error;

      toast({
        title: "Ubicación eliminada",
        description: `"${deletingLocation.name}" fue eliminada.`,
      });

      setDeleteDialogOpen(false);
      setDeletingLocation(null);
      fetchLocations(selectedOrg.id);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo eliminar. Es posible que tenga registros asociados.";
      console.error("Error deleting location:", error);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Ubicaciones — Nomia" description="Administrá las sucursales y ubicaciones de fichaje." path="/admin/ubicaciones" noindex />
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center gap-4">
          <Button asChild variant="ghost" size="icon" className="lg:hidden">
            <Link to={ROUTES.PANEL} aria-label="Volver">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-bold text-lg">Gestión de Ubicaciones</h1>
            <p className="text-xs text-muted-foreground">Administrá las sedes y oficinas de tu organización</p>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Organization Selector */}
        {isLoadingOrgs ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : organizations.length === 0 ? (
          <Card className="glass-card">
            <CardContent className="py-12 text-center">
              <Building2 className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
              <p className="text-muted-foreground">No tenés organizaciones creadas.</p>
              <p className="text-sm text-muted-foreground mt-1">
                Creá una organización primero desde{" "}
                <Link to={ROUTES.ADMIN_EMPLEADOS} className="text-primary underline">
                  Gestión de Usuarios
                </Link>.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {organizations.length > 1 && (
              <div>
                <Label className="text-sm font-medium text-muted-foreground mb-3 block">Seleccioná una organización</Label>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {organizations.map((org) => (
                    <Card
                      key={org.id}
                      className={`cursor-pointer transition-all hover:shadow-md ${
                        selectedOrg?.id === org.id
                          ? "ring-2 ring-primary border-primary shadow-md"
                          : "glass-card hover-lift"
                      }`}
                      onClick={() => setSelectedOrg(org)}
                    >
                      <CardContent className="p-4 flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          selectedOrg?.id === org.id ? "bg-primary/20" : "bg-muted"
                        }`}>
                          <Building2 className={`w-5 h-5 ${
                            selectedOrg?.id === org.id ? "text-primary" : "text-muted-foreground"
                          }`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{org.name}</p>
                        </div>
                        {selectedOrg?.id === org.id && (
                          <ChevronRight className="w-4 h-4 text-primary" />
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Locations Section */}
            {selectedOrg && (
              <Card className="glass-card">
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="flex items-center gap-2">
                        <MapPin className="w-5 h-5 shrink-0" />
                        <span className="truncate">Ubicaciones de {selectedOrg.name}</span>
                      </CardTitle>
                      <CardDescription>
                        {locations.length === 0
                          ? "Aún no hay ubicaciones registradas"
                          : `${locations.length} ubicación${locations.length !== 1 ? "es" : ""} registrada${locations.length !== 1 ? "s" : ""}`}
                      </CardDescription>
                    </div>
                    <Dialog open={createDialogOpen} onOpenChange={(open) => {
                      setCreateDialogOpen(open);
                      if (!open) resetForm();
                    }}>
                      <DialogTrigger asChild>
                        <Button variant="hero" size="sm">
                          <Plus className="w-4 h-4 mr-2" />
                          Nueva ubicación
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Crear nueva ubicación</DialogTitle>
                          <DialogDescription>
                            Agregá una sede u oficina a {selectedOrg.name}
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label htmlFor="loc-name">Nombre *</Label>
                            <Input
                              id="loc-name" {...fieldA11y("loc-name", nameError)}
                              placeholder="Ej: Oficina Central, Sucursal Norte..."
                              value={formName}
                              onChange={(e) => {
                                setFormName(e.target.value);
                                setNameError("");
                              }}
                              onKeyDown={(e) => e.key === "Enter" && handleCreateLocation()}
                            />
                            <FieldError id="loc-name" message={nameError} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="loc-address">Dirección</Label>
                            <Input
                              id="loc-address"
                              placeholder="Ej: Av. Principal 123, Ciudad..."
                              value={formAddress}
                              onChange={(e) => setFormAddress(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleCreateLocation()}
                            />
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => { setCreateDialogOpen(false); resetForm(); }}>
                            Cancelar
                          </Button>
                          <Button onClick={handleCreateLocation} disabled={isSaving}>
                            {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Crear ubicación
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                </CardHeader>
                <CardContent>
                  {isLoadingLocations ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    </div>
                  ) : locations.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <MapPin className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>No hay ubicaciones registradas</p>
                      <p className="text-sm mt-1">Creá una ubicación para empezar a generar códigos QR</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead className="font-semibold">Nombre</TableHead>
                            <TableHead className="font-semibold hidden sm:table-cell">Dirección</TableHead>
                            <TableHead className="font-semibold">Estado</TableHead>
                            <TableHead className="font-semibold text-center hidden sm:table-cell">Registros hoy</TableHead>
                            <TableHead className="font-semibold text-right">Acciones</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {locations.map((loc) => (
                            <TableRow key={loc.id} className={`hover:bg-muted/30 ${!loc.is_active ? "opacity-60" : ""}`}>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <MapPin className="w-4 h-4 text-muted-foreground" />
                                  <span className="font-medium">{loc.name}</span>
                                </div>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell">
                                <span className="text-sm text-muted-foreground">
                                  {loc.address || "—"}
                                </span>
                              </TableCell>
                              <TableCell>
                                {loc.is_active ? (
                                  <Badge className="bg-success text-success-foreground hover:bg-success/80">Activa</Badge>
                                ) : (
                                  <Badge variant="secondary">Inactiva</Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-center hidden sm:table-cell">
                                <span className="text-sm font-mono">{loc.attendance_count || 0}</span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center justify-end gap-1">
                                  <Button aria-label="Imprimir cartel QR"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => openPosterDialog(loc)}
                                    title="Imprimir Cartel QR (A4)"
                                  >
                                    <Printer className="w-4 h-4 text-primary" />
                                  </Button>
                                  <Button aria-label="Editar ubicación"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => openEditDialog(loc)}
                                    title="Editar"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </Button>
                                  <Button aria-label={loc.is_active ? "Desactivar ubicación" : "Activar ubicación"}
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => handleToggleActive(loc)}
                                    title={loc.is_active ? "Desactivar" : "Activar"}
                                  >
                                    {loc.is_active ? (
                                      <ToggleRight className="w-4 h-4 text-success" />
                                    ) : (
                                      <ToggleLeft className="w-4 h-4 text-muted-foreground" />
                                    )}
                                  </Button>
                                  <Button aria-label="Eliminar ubicación"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive hover:text-destructive"
                                    onClick={() => {
                                      setDeletingLocation(loc);
                                      setDeleteDialogOpen(true);
                                    }}
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </main>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={(open) => {
        setEditDialogOpen(open);
        if (!open) {
          resetForm();
          setEditingLocation(null);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar ubicación</DialogTitle>
            <DialogDescription>
              Modifica los datos de esta ubicación
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nombre *</Label>
              <Input
                id="edit-name" {...fieldA11y("edit-name", nameError)}
                placeholder="Ej: Oficina Central, Sucursal Norte..."
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  setNameError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleEditLocation()}
              />
              <FieldError id="edit-name" message={nameError} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-address">Dirección</Label>
              <Input
                id="edit-address"
                placeholder="Ej: Av. Principal 123, Ciudad..."
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleEditLocation()}
              />
            </div>
            <div className="space-y-2">
              <Label>Modo antifraude de sucursal</Label>
              <Select
                value={branchMode}
                onValueChange={(v) => setBranchMode(v as "dynamic_qr" | "static_qr_gps_selfie" | "hybrid")}
              >
                <SelectTrigger aria-label="Modo antifraude">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dynamic_qr">A) QR dinámico rotativo (tablet/caja)</SelectItem>
                  <SelectItem value="static_qr_gps_selfie">B) Cartel QR impreso + GPS puntual + Selfie</SelectItem>
                  <SelectItem value="hybrid">Híbrido (ambos habilitados)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {branchMode !== "dynamic_qr" && (
              <div className="space-y-2">
                <Label htmlFor="edit-radius">Radio de geocerco GPS (metros)</Label>
                <Input
                  id="edit-radius"
                  type="number"
                  min={20}
                  max={1000}
                  value={branchRadius}
                  onChange={(e) => setBranchRadius(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Si falla el GPS o señal, la fichada no se bloquea: queda como &quot;Fichada con alerta&quot; para aprobar en 1 toque.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditDialogOpen(false); resetForm(); setEditingLocation(null); }}>
              Cancelar
            </Button>
            <Button onClick={handleEditLocation} disabled={isSaving}>
              {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Guardar cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Static QR Poster Dialog */}
      <Dialog open={Boolean(posterLocation)} onOpenChange={(open) => { if (!open) setPosterLocation(null); }}>
        <DialogContent className="sm:max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Cartel QR — {posterLocation?.location.name}</DialogTitle>
            <DialogDescription>
              Imprimí este cartel en A4 y pegalo en el acceso del local. Ubicación puntual solo al escanear (cero rastreo 24/7).
            </DialogDescription>
          </DialogHeader>
          {posterLocation && (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="bg-white p-5 rounded-2xl border shadow-sm">
                <QRCode value={posterLocation.payload} size={200} />
              </div>
              <p className="text-xs font-mono text-muted-foreground break-all px-2">
                {posterLocation.payload}
              </p>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setPosterLocation(null)}>Cerrar</Button>
            <Button onClick={() => window.print()}>
              <Printer className="w-4 h-4 mr-2" />
              Imprimir A4
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar ubicación?</AlertDialogTitle>
            <AlertDialogDescription>
              Estás por eliminar <strong>"{deletingLocation?.name}"</strong>. Esta acción no se puede deshacer.
              {(deletingLocation?.attendance_count ?? 0) > 0 && (
                <span className="block mt-2 text-warning font-medium">
                  Esta ubicación tiene registros de asistencia asociados. Considera desactivarla en lugar de eliminarla.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteLocation}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isSaving}
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminLocations;
