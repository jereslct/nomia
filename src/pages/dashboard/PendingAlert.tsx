import { Button } from "@/components/ui/button";
import { ChevronRight, Mail, X } from "lucide-react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";

interface Props {
  isAdmin: boolean;
  pendingCount: number;
  alertDismissed: boolean;
  setAlertDismissed: (dismissed: boolean) => void;
}

export function PendingAlert({ isAdmin, pendingCount, alertDismissed, setAlertDismissed }: Props) {
  return (
    <>
      {/* Pending Invitations Alert */}
      {isAdmin && pendingCount > 0 && !alertDismissed && (
        <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-warning/10 border border-warning/20">
          <div className="w-10 h-10 rounded-xl bg-warning/20 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5 text-warning" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm">
              {pendingCount === 1
                ? "Tenés 1 invitación pendiente"
                : `Tenés ${pendingCount} invitaciones pendientes`}
            </p>
            <p className="text-xs text-muted-foreground">
              {pendingCount === 1
                ? "Un usuario aún no aceptó su invitación"
                : `${pendingCount} usuarios aún no aceptaron sus invitaciones`}
            </p>
          </div>
          <Link to={ROUTES.ADMIN_EMPLEADOS}>
            <Button variant="outline" size="sm" className="shrink-0 text-xs">
              Gestionar
              <ChevronRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 h-8 w-8"
            onClick={() => setAlertDismissed(true)}
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      )}
    </>
  );
}
