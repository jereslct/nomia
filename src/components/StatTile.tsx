import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  accent: "bg-accent/10 text-accent",
  neutral: "bg-muted text-muted-foreground",
};

interface Props {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone: keyof typeof TONES;
  /** Con onClick es un filtro: se puede usar con teclado y anuncia si esta activo. */
  onClick?: () => void;
  pressed?: boolean;
}

export function StatTile({ label, value, icon: Icon, tone, onClick, pressed }: Props) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": pressed } : {})}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left",
        onClick && "transition-colors hover:border-primary/50",
        pressed && "ring-2 ring-primary",
      )}
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", TONES[tone])}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground sm:text-sm">{label}</span>
        <span className="block text-2xl font-bold tabular-nums">{value}</span>
      </span>
    </Tag>
  );
}
