import { FieldError, fieldA11y } from "@/components/FieldError";
import { useState } from "react";
import { Loader2, Mail, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { emailSchema, type Organization } from "./shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedOrg: Organization;
  userId?: string;
  onInvited: () => void;
}

export function InviteDialog({ open, onOpenChange, selectedOrg, userId, onInvited }: Props) {
  const { toast } = useToast();
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [emailError, setEmailError] = useState("");

  const handleInvite = async () => {
    setEmailError("");
    
    try {
      emailSchema.parse(inviteEmail);
    } catch {
      setEmailError("Ingresá un correo electrónico válido");
      return;
    }

    if (!userId) return;

    setIsInviting(true);

    try {
      // Check if already invited
      const { data: existing } = await supabase
        .from("organization_members")
        .select("id, status")
        .eq("organization_id", selectedOrg.id)
        .eq("invited_email", inviteEmail.toLowerCase())
        .maybeSingle();

      if (existing) {
        toast({
          title: "Usuario ya invitado",
          description: existing.status === "accepted" 
            ? "Este usuario ya es parte de esta organización."
            : "Ya existe una invitación pendiente para este correo.",
          variant: "destructive",
        });
        setIsInviting(false);
        return;
      }

      // Check if user already exists in the system
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("email", inviteEmail.toLowerCase())
        .maybeSingle();

      // Create invitation
      const { data: invitation, error } = await supabase
        .from("organization_members")
        .insert({
          organization_id: selectedOrg.id,
          invited_email: inviteEmail.toLowerCase(),
          invited_by: userId,
          user_id: existingProfile?.user_id || null,
          status: existingProfile ? "accepted" : "pending",
          accepted_at: existingProfile ? new Date().toISOString() : null,
        }).select("id").single();

      if (error) throw error;

      // Send invitation email for pending invitations
      if (!existingProfile) {
        try {
          const appUrl = window.location.origin;
          const { error: emailError } = await supabase.functions.invoke("send-invitation-email", {
            body: { invitation_id: invitation.id },
          });

          if (emailError) {
            console.error("Error sending invitation email:", emailError);
            // Don't fail the invitation, just log the error
          }
        } catch (emailErr) {
          console.error("Failed to send invitation email:", emailErr);
        }
      }

      toast({
        title: existingProfile ? "Empleado agregado" : "Invitación enviada",
        description: existingProfile 
          ? `${inviteEmail} ha sido agregado a "${selectedOrg.name}".`
          : `Se envió un correo de invitación a ${inviteEmail}.`,
      });

      setInviteEmail("");
      onOpenChange(false);
      onInvited();
    } catch (error) {
      console.error("Error inviting:", error);
      toast({
        title: "Error",
        description: "No se pudo enviar la invitación. Intentá de nuevo.",
        variant: "destructive",
      });
    } finally {
      setIsInviting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="hero" size="sm">
          <UserPlus className="w-4 h-4" />
          Invitar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invitar Empleado</DialogTitle>
          <DialogDescription>
            Ingresá el correo electrónico del empleado que querés agregar a "{selectedOrg.name}".
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="email">Correo electrónico</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="email"
                  {...fieldA11y("email", emailError)}
                type="email"
                placeholder="empleado@email.com"
                className="pl-10"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  setEmailError("");
                }}
              />
            </div>
            <FieldError id="email" message={emailError} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleInvite} disabled={isInviting || !inviteEmail}>
            {isInviting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Enviando...
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                Enviar Invitación
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
