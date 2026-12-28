import { AlertCircle, CheckCircle, LogOut, XCircle, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "late" | "missing" | "done";

const TONES: Record<Tone, { icon: LucideIcon; className: string }> = {
  ok: { icon: CheckCircle, className: "border-transparent bg-success text-success-foreground" },
  late: { icon: AlertCircle, className: "border-transparent bg-warning text-warning-foreground" },
  missing: { icon: XCircle, className: "border-border text-foreground" },
  done: { icon: LogOut, className: "border-transparent bg-secondary text-secondary-foreground" },
};

/** Estado de asistencia: siempre con texto e icono, nunca solo color. */
export function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  const { icon: Icon, className } = TONES[tone];
  return (
    <Badge variant="outline" className={cn("gap-1 whitespace-nowrap", className)}>
      <Icon className="h-3 w-3" aria-hidden />
      {children}
    </Badge>
  );
}
