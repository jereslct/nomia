import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, Loader2, Bell, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface Props {
  pendingCount: number;
  pendingInvitations: { id: string; invited_email: string; organization_name?: string; created_at: string }[];
  loadingInvitations: boolean;
}

export function Notifications({ pendingCount, pendingInvitations, loadingInvitations }: Props) {
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" aria-label="Notificaciones">
            <Bell className="w-5 h-5" />
            {pendingCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="p-4 border-b border-border">
            <h4 className="font-semibold text-sm">Notificaciones</h4>
            <p className="text-xs text-muted-foreground">
              {pendingCount > 0
                ? `${pendingCount} invitación${pendingCount > 1 ? "es" : ""} pendiente${pendingCount > 1 ? "s" : ""}`
                : "No hay notificaciones"}
            </p>
          </div>
          <div className="max-h-64 overflow-y-auto">
            {loadingInvitations ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : pendingInvitations.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">Todo al día</p>
              </div>
            ) : (
              pendingInvitations.slice(0, 5).map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors border-b border-border last:border-0"
                >
                  <div className="w-8 h-8 rounded-full bg-warning/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Mail className="w-4 h-4 text-warning" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {inv.invited_email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {inv.organization_name} · {new Date(inv.created_at).toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-warning border-warning/30 shrink-0 text-xs">
                    Pendiente
                  </Badge>
                </div>
              ))
            )}
          </div>
          {pendingCount > 0 && (
            <div className="p-3 border-t border-border">
              <Link to={ROUTES.ADMIN_EMPLEADOS} className="w-full">
                <Button variant="outline" size="sm" className="w-full text-xs">
                  Ver todas las invitaciones
                  <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
              </Link>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
