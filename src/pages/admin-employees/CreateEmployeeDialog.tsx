import { FieldError, fieldA11y } from "@/components/FieldError";
import { useEffect, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { employeeSchema } from "@/lib/employeeValidation";
import type { Organization } from "./shared";

interface Props {
  organizations: Organization[];
  selectedOrgId?: string;
  onCreated: (organizationId: string) => void;
}

export function CreateEmployeeDialog({ organizations, selectedOrgId, onCreated }: Props) {
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createFullName, setCreateFullName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createOrgId, setCreateOrgId] = useState("");
  const [createPhone, setCreatePhone] = useState("");
  const [createRole, setCreateRole] = useState<"user" | "admin">("user");
  const [createLocationId, setCreateLocationId] = useState("");
  const [createShiftId, setCreateShiftId] = useState("");
  const [createError, setCreateError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<string, string>>>({});
  const [isCreatingEmployee, setIsCreatingEmployee] = useState(false);
  const [createdSummary, setCreatedSummary] = useState<{ full_name: string; email: string; password: string } | null>(null);
  const [orgLocations, setOrgLocations] = useState<{ id: string; name: string }[]>([]);
  const [orgShifts, setOrgShifts] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!createOrgId) {
      setOrgLocations([]);
      setOrgShifts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: locs }, { data: shifts }] = await Promise.all([
        supabase.from("locations").select("id, name").eq("organization_id", createOrgId).eq("is_active", true).order("name"),
        supabase.from("work_shifts").select("id, name").eq("organization_id", createOrgId).order("name"),
      ]);
      if (cancelled) return;
      setOrgLocations(locs || []);
      setOrgShifts(shifts || []);
    })();
    return () => { cancelled = true; };
  }, [createOrgId]);

  const generatePassword = () => {
    const chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint32Array(12);
    crypto.getRandomValues(bytes);
    const pwd = Array.from(bytes, (b) => chars[b % chars.length]).join("");
    setCreatePassword(pwd);
  };

  const openCreateDialog = () => {
    setCreateFullName("");
    setCreateEmail("");
    setCreatePassword("");
    setCreatePhone("");
    setCreateRole("user");
    setCreateLocationId("");
    setCreateShiftId("");
    setCreateError("");
    setFieldErrors({});
    setCreatedSummary(null);
    setCreateOrgId(selectedOrgId || organizations[0]?.id || "");
    setCreateDialogOpen(true);
  };

  const handleCreateEmployee = async () => {
    setCreateError("");
    const validated = employeeSchema.safeParse({
      full_name:createFullName.trim(), email:createEmail.trim().toLowerCase(), password:createPassword,
      organization_id:createOrgId, phone_number:createPhone.trim()||null, role:createRole,
      location_id:createLocationId||null, shift_id:createShiftId||null,
    });
    if (!validated.success) {
      const next: Record<string, string> = {};
      for (const issue of validated.error.issues) next[String(issue.path[0])] ??= issue.message;
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});

    setIsCreatingEmployee(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-employee", {
        body: validated.data,
      });

      const payload = data as { error?: string; success?: boolean } | null;
      if (error || payload?.error) {
        setCreateError(payload?.error || "No se pudo crear el empleado. Intentá de nuevo.");
        return;
      }

      setCreatedSummary({
        full_name: createFullName.trim(),
        email: createEmail.trim().toLowerCase(),
        password: createPassword,
      });
      toast({
        title: "Empleado dado de alta",
        description: `${createFullName.trim()} ya puede iniciar sesión.`,
      });

      onCreated(createOrgId);
    } catch (err) {
      console.error("Error creating employee:", err);
      setCreateError("No se pudo crear el empleado. Intentá de nuevo.");
    } finally {
      setIsCreatingEmployee(false);
    }
  };

  return (
    <Dialog open={createDialogOpen} onOpenChange={(open) => { setCreateDialogOpen(open); if (!open) { setCreatePassword(""); setCreatedSummary(null); } }}>
      <DialogTrigger asChild>
        <Button variant="hero" size="sm" onClick={openCreateDialog} disabled={organizations.length === 0}>
          <UserPlus className="w-4 h-4" />
          Dar de alta empleado
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Dar de alta empleado</DialogTitle>
          <DialogDescription>
            Creá la cuenta del empleado con una contraseña temporal. Va a poder ingresar enseguida.
          </DialogDescription>
        </DialogHeader>

        {createdSummary ? (
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-success/30 bg-success/10 p-4 space-y-1 text-sm">
              <p className="font-medium">{createdSummary.full_name} ya puede ingresar</p>
              <p><span className="text-muted-foreground">Correo: </span>{createdSummary.email}</p>
              <p><span className="text-muted-foreground">Contraseña: </span>{createdSummary.password}</p>
            </div>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `Correo: ${createdSummary.email}\nContraseña: ${createdSummary.password}`
                );
                toast({ title: "Datos copiados", description: "Ya podés enviárselos al empleado." });
              }}
            >
              Copiar datos de acceso
            </Button>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cerrar</Button>
              <Button onClick={openCreateDialog}>
                <UserPlus className="w-4 h-4" />
                Cargar otro
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="empName">Nombre completo *</Label>
                <Input {...fieldA11y("empName", fieldErrors.full_name)} id="empName" maxLength={120} value={createFullName} onChange={(e) => setCreateFullName(e.target.value)} placeholder="Ej: Ana Pérez" />
                <FieldError id="empName" message={fieldErrors.full_name} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="empEmail">Correo electrónico *</Label>
                <Input {...fieldA11y("empEmail", fieldErrors.email)} id="empEmail" type="email" maxLength={254} value={createEmail} onChange={(e) => setCreateEmail(e.target.value)} placeholder="empleado@email.com" />
                <FieldError id="empEmail" message={fieldErrors.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="empPass">Contraseña temporal *</Label>
                <div className="flex gap-2">
                  <Input {...fieldA11y("empPass", fieldErrors.password)} id="empPass" type="password" maxLength={72} value={createPassword} onChange={(e) => setCreatePassword(e.target.value)} placeholder="Mínimo 8 caracteres" />
                  <Button type="button" variant="outline" onClick={generatePassword}>Generar</Button>
                </div>
                <FieldError id="empPass" message={fieldErrors.password} />
              </div>
              <div className="space-y-2">
                <Label>Organización *</Label>
                <Select value={createOrgId} onValueChange={(v) => { setCreateOrgId(v); setCreateLocationId(""); setCreateShiftId(""); }}>
                  <SelectTrigger aria-label="Organización" {...fieldA11y("empOrg", fieldErrors.organization_id)}><SelectValue placeholder="Seleccioná una organización" /></SelectTrigger>
                  <SelectContent>
                    {organizations.map((o) => (
                      <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="empPhone">Teléfono</Label>
                  <Input {...fieldA11y("empPhone", fieldErrors.phone_number)} id="empPhone" maxLength={40} value={createPhone} onChange={(e) => setCreatePhone(e.target.value)} placeholder="Opcional" />
                  <FieldError id="empPhone" message={fieldErrors.phone_number} />
                </div>
                <div className="space-y-2">
                  <Label>Rol</Label>
                  <Select value={createRole} onValueChange={(v) => setCreateRole(v as "user" | "admin")}>
                    <SelectTrigger aria-label="Rol"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">Empleado</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Sucursal</Label>
                  <Select value={createLocationId} onValueChange={setCreateLocationId} disabled={orgLocations.length === 0}>
                    <SelectTrigger aria-label="Sucursal"><SelectValue placeholder={orgLocations.length ? "Opcional" : "Sin sucursales"} /></SelectTrigger>
                    <SelectContent>
                      {orgLocations.map((l) => (
                        <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Turno</Label>
                  <Select value={createShiftId} onValueChange={setCreateShiftId} disabled={orgShifts.length === 0}>
                    <SelectTrigger aria-label="Turno"><SelectValue placeholder={orgShifts.length ? "Opcional" : "Sin turnos"} /></SelectTrigger>
                    <SelectContent>
                      {orgShifts.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <FieldError id="empOrg" message={fieldErrors.organization_id} />
              {createError && <p role="alert" className="text-sm text-destructive">{createError}</p>}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleCreateEmployee} disabled={isCreatingEmployee}>
                {isCreatingEmployee ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Creando...</>
                ) : (
                  <><UserPlus className="w-4 h-4" /> Crear empleado</>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
