import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatTime } from "./shared";

type OpenShift = { user_id: string; name: string; entryAt: string; location_id: string };

interface Props {
  openOver12h: OpenShift[];
  closingUserId: string | null;
  handleQuickCloseForgottenExit: (item: OpenShift) => void;
}

export function ForgottenExits({ openOver12h, closingUserId, handleQuickCloseForgottenExit }: Props) {
  return (
    <>
      {/* Alert Tray: Forgotten exits (>12h) resolvable in 1 tap */}
      {openOver12h.length > 0 && (
        <Card className="border-warning/40 bg-warning/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-warning">
              <AlertTriangle className="w-5 h-5" />
              Alertas para resolver en 1 toque ({openOver12h.length})
            </CardTitle>
            <CardDescription>Turnos abiertos por más de 12 horas (posible olvido de salida)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {openOver12h.map((item) => (
              <div key={item.user_id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-background border border-border">
                <div className="text-sm">
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-xs text-muted-foreground">Entrada abierta desde {formatTime(item.entryAt)}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={closingUserId === item.user_id}
                  onClick={() => handleQuickCloseForgottenExit(item)}
                >
                  {closingUserId === item.user_id ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <CheckCircle2 className="w-4 h-4 mr-1.5 text-success" />}
                  Cerrar salida ahora
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
