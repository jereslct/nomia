import { FieldError, fieldA11y } from "@/components/FieldError";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ClipboardPen, LogIn, LogOut } from "lucide-react";
import type { LocationOption } from "./shared";

interface Props {
  manualDialogOpen: boolean;
  setManualDialogOpen: (open: boolean) => void;
  allOrgs: { id: string; name: string }[];
  manualOrgFilter: string;
  setManualOrgFilter: (value: string) => void;
  manualUserId: string;
  setManualUserId: (value: string) => void;
  filteredManualEmployees: { user_id: string; full_name: string; org_id: string }[];
  manualRecordType: "entrada" | "salida";
  setManualRecordType: (type: "entrada" | "salida") => void;
  manualDate: string;
  setManualDate: (value: string) => void;
  manualTime: string;
  setManualTime: (value: string) => void;
  locations: LocationOption[];
  manualLocationId: string;
  setManualLocationId: (value: string) => void;
  handleManualRecord: () => void;
  isSubmittingManual: boolean;
  manualError: string;
}

export function ManualRecordDialog({ manualDialogOpen, setManualDialogOpen, allOrgs, manualOrgFilter, setManualOrgFilter, manualUserId, setManualUserId, filteredManualEmployees, manualRecordType, setManualRecordType, manualDate, setManualDate, manualTime, setManualTime, locations, manualLocationId, setManualLocationId, handleManualRecord, isSubmittingManual, manualError }: Props) {
  return (
    <>
      {/* Manual Registration Dialog */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen} modal={false}>
        <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardPen className="w-5 h-5" />
              Registro Manual de Asistencia
            </DialogTitle>
            <DialogDescription>
              Registrá manualmente la entrada o salida de un empleado. Útil para correcciones o excepciones.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {allOrgs.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="manual-org-filter">Organización</Label>
                <Select value={manualOrgFilter} onValueChange={(v) => { setManualOrgFilter(v); setManualUserId(""); }}>
                  <SelectTrigger id="manual-org-filter">
                    <SelectValue placeholder="Todas las organizaciones" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las organizaciones</SelectItem>
                    {allOrgs.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="manual-employee">Empleado</Label>
              <Select value={manualUserId} onValueChange={setManualUserId}>
                <SelectTrigger id="manual-employee">
                  <SelectValue placeholder="Seleccioná un empleado" />
                </SelectTrigger>
                <SelectContent>
                  {filteredManualEmployees.map((emp) => (
                    <SelectItem key={emp.user_id} value={emp.user_id}>
                      {emp.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="manual-type">Tipo de registro</Label>
              <Select value={manualRecordType} onValueChange={(v) => setManualRecordType(v as "entrada" | "salida")}>
                <SelectTrigger id="manual-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="entrada">
                    <span className="flex items-center gap-2">
                      <LogIn className="w-4 h-4 text-success" />
                      Entrada
                    </span>
                  </SelectItem>
                  <SelectItem value="salida">
                    <span className="flex items-center gap-2">
                      <LogOut className="w-4 h-4 text-muted-foreground" />
                      Salida
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="manual-date">Fecha</Label>
                <Input
                  id="manual-date"
                    {...fieldA11y("manual", manualError && !manualDate ? manualError : "")}
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="manual-time">Hora</Label>
                <Input
                  id="manual-time"
                    {...fieldA11y("manual", manualError && !manualTime ? manualError : "")}
                  type="time"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                />
              </div>
            </div>

            {locations.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="manual-location">Ubicación</Label>
                <Select value={manualLocationId} onValueChange={setManualLocationId}>
                  <SelectTrigger id="manual-location">
                    <SelectValue placeholder="Seleccioná una ubicación" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <FieldError id="manual" message={manualError} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleManualRecord}
              disabled={isSubmittingManual || !manualUserId || !manualLocationId}
            >
              {isSubmittingManual ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                <>
                  <ClipboardPen className="w-4 h-4" />
                  Registrar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
