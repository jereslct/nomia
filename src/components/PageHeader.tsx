import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  backTo: string;
  /** Mismo ancho que el contenido: "narrow" para pantallas del empleado. */
  width?: "narrow" | "wide";
  children?: ReactNode;
}

/** Encabezado de pantalla: volver (solo sin menú lateral), título y acciones. */
export function PageHeader({ title, subtitle, backTo, width = "wide", children }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
      <div
        className={cn(
          "mx-auto px-4 min-h-16 py-2 flex items-center justify-between gap-2 flex-wrap",
          width === "narrow" ? "max-w-3xl" : "max-w-6xl",
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="ghost" size="icon" className="shrink-0 lg:hidden">
            <Link to={backTo} aria-label="Volver">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="font-bold text-lg">{title}</h1>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {children && <div className="flex items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}
