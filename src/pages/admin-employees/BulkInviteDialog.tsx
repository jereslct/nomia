import { FieldError, fieldA11y } from "@/components/FieldError";
import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { emailSchema, type Organization } from "./shared";

interface Props {
  selectedOrg: Organization;
  userId?: string;
  onDone: () => void;
}

export function BulkInviteDialog({ selectedOrg, userId, onDone }: Props) {
  const { toast } = useToast();
  const [bulkInviteDialogOpen, setBulkInviteDialogOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState("");
  const [isBulkInviting, setIsBulkInviting] = useState(false);
  const [listError, setListError] = useState("");

  const handleBulkInviteCSV = async () => {
    if (!userId) return;
    const lines = bulkCsvText.split(/[\n,;]+/).map((l) => l.trim().toLowerCase()).filter(Boolean);
    const validEmails = lines.filter((line) => {
      try { emailSchema.parse(line); return true; } catch { return false; }
    });
    if (validEmails.length === 0) {
      setListError("No se encontraron correos válidos.");
      return;
    }
    setListError("");
    setIsBulkInviting(true);
    let successCount = 0;
    let skipCount = 0;
    for (const email of validEmails) {
      const { data: existing } = await supabase
        .from("organization_members")
        .select("id")
        .eq("organization_id", selectedOrg.id)
        .eq("invited_email", email)
        .maybeSingle();
      if (existing) { skipCount++; continue; }
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("email", email)
        .maybeSingle();
      const { data: invitation, error } = await supabase.from("organization_members").insert({
        organization_id: selectedOrg.id,
        invited_email: email,
        invited_by: userId,
        user_id: existingProfile?.user_id || null,
        status: existingProfile ? "accepted" : "pending",
        accepted_at: existingProfile ? new Date().toISOString() : null,
      }).select("id").single();
      if (!error) {
        successCount++;
        if (!existingProfile) {
          try {
            await supabase.functions.invoke("send-invitation-email", {
              body: { invitation_id: invitation.id },
            });
          } catch { /* non-critical */ }
        }
      }
    }
    toast({ title: "Invitación masiva completada", description: `${successCount} invitados, ${skipCount} omitidos (ya existían).` });
    setBulkCsvText("");
    setBulkInviteDialogOpen(false);
    setIsBulkInviting(false);
    onDone();
  };

  return (
    <Dialog open={bulkInviteDialogOpen} onOpenChange={setBulkInviteDialogOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Upload className="w-4 h-4" />
          Invitación masiva
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invitación Masiva</DialogTitle>
          <DialogDescription>
            Pegá una lista de correos electrónicos separados por comas, punto y coma, o líneas nuevas.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <Label htmlFor="bulkEmails">Correos electrónicos</Label>
          <textarea
            id="bulkEmails"
                {...fieldA11y("bulkEmails", listError)}
            className="w-full h-32 p-3 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder={"empleado1@email.com\nempleado2@email.com\nempleado3@email.com"}
            value={bulkCsvText}
            onChange={(e) => { setBulkCsvText(e.target.value); setListError(""); }}
          />
          <FieldError id="bulkEmails" message={listError} />
              <p className="text-xs text-muted-foreground">
            {bulkCsvText.split(/[\n,;]+/).filter((l) => l.trim()).length} correo(s) detectados
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setBulkInviteDialogOpen(false)}>Cancelar</Button>
          <Button onClick={handleBulkInviteCSV} disabled={isBulkInviting || !bulkCsvText.trim()}>
            {isBulkInviting ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando...</> : <><Upload className="w-4 h-4" /> Invitar a todos</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
