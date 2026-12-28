import { z } from "zod";
import { Badge } from "@/components/ui/badge";

export interface Organization {
  id: string;
  owner_id?: string;
  name: string;
  created_at: string;
  member_count?: number;
}

export interface OrganizationMember {
  id: string;
  user_id: string | null;
  invited_email: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  accepted_at: string | null;
  organization_id?: string;
  organization_name?: string;
  profile?: {
    full_name: string;
    avatar_url: string | null;
    phone_number: string | null;
  } | null;
  entryStatus?: "a_tiempo" | "tarde" | "ausente" | null;
}

export const emailSchema = z.string().email("Correo electrónico inválido");
export const orgNameSchema = z.string().min(2, "El nombre debe tener al menos 2 caracteres").max(100);

export const getStatusText = (status: string) => {
  switch (status) {
    case "accepted":
      return <span className="text-success font-medium">Aceptada</span>;
    case "pending":
      return <span className="text-warning font-medium">Pendiente</span>;
    case "rejected":
      return <span className="text-destructive font-medium">Rechazada</span>;
    default:
      return <span className="text-muted-foreground">Desconocida</span>;
  }
};

export const getEntryStatusBadge = (entryStatus: "a_tiempo" | "tarde" | "ausente" | null | undefined) => {
  if (!entryStatus || entryStatus === "ausente") return <span className="text-muted-foreground/50">Sin registro</span>;
  if (entryStatus === "a_tiempo") return <Badge className="bg-success text-success-foreground">A tiempo</Badge>;
  if (entryStatus === "tarde") return <Badge className="bg-warning text-warning-foreground">Tarde</Badge>;
  return <span className="text-muted-foreground/50">—</span>;
};

export const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};
