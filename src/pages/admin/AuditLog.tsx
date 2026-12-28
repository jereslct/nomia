import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";

interface Props {
  auditEvents: { id: string; event: string; created_at: string }[];
}

export function AuditLog({ auditEvents }: Props) {
  return (
    <>
      {/* Immutable Audit Log (read-only) */}
      {auditEvents.length > 0 && (
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              Historial Inmutable de Auditoría
            </CardTitle>
            <CardDescription>Últimos eventos registrados por el servidor (solo lectura)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {auditEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-muted/40 text-xs">
                  <span className="font-mono font-medium">{ev.event}</span>
                  <span className="text-muted-foreground">{new Date(ev.created_at).toLocaleString("es-AR")}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
