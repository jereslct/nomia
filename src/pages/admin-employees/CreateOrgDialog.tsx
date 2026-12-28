import { FieldError, fieldA11y } from "@/components/FieldError";
import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { orgNameSchema, type Organization } from "./shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId?: string;
  onCreated: (organization: Organization) => void;
}

export function CreateOrgDialog({ open, onOpenChange, userId, onCreated }: Props) {
  const { toast } = useToast();
  const [newOrgName, setNewOrgName] = useState("");
  const [isCreatingOrg, setIsCreatingOrg] = useState(false);
  const [orgNameError, setOrgNameError] = useState("");

  const handleCreateOrg = async () => {
    setOrgNameError("");
    
    try {
      orgNameSchema.parse(newOrgName);
    } catch {
      setOrgNameError("El nombre debe tener entre 2 y 100 caracteres");
      return;
    }

    if (!userId) return;

    setIsCreatingOrg(true);

    try {
      const { data: newOrg, error } = await supabase
        .from("organizations")
        .insert({
          name: newOrgName.trim(),
          owner_id: userId,
        })
        .select("id, name, created_at, owner_id")
        .single();

      if (error) throw error;

      const orgWithCount = { ...newOrg, member_count: 0 };
      onCreated(orgWithCount);
      setNewOrgName("");
      onOpenChange(false);

      toast({
        title: "Organización creada",
        description: `"${newOrg.name}" ha sido creada exitosamente.`,
      });
    } catch (error) {
      console.error("Error creating organization:", error);
      toast({
        title: "Error",
        description: "No se pudo crear la organización.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingOrg(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="w-4 h-4" />
          Nueva Organización
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Crear Organización</DialogTitle>
          <DialogDescription>
            Creá una nueva organización para gestionar un grupo de empleados.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="orgName">Nombre de la organización</Label>
            <Input
              id="orgName"
              {...fieldA11y("orgName", orgNameError)}
              placeholder="Ej: Sucursal Norte"
              value={newOrgName}
              onChange={(e) => {
                setNewOrgName(e.target.value);
                setOrgNameError("");
              }}
            />
            <FieldError id="orgName" message={orgNameError} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleCreateOrg} disabled={isCreatingOrg || !newOrgName.trim()}>
            {isCreatingOrg ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creando...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Crear
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
