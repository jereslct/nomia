import { Suspense, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertTriangle, BarChart3, Clock, CreditCard, FolderOpen, History, Home, Loader2, MapPin,
  Menu, Palmtree, QrCode, Receipt, ScanLine, User, Users, Activity, type LucideIcon,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

type Item = { to: string; label: string; icon: LucideIcon; also?: string[] };
type Group = { title: string; items: Item[] };

const ADMIN_GROUPS: Group[] = [
  { title: "Hoy", items: [
    { to: ROUTES.PANEL, label: "Inicio", icon: Home },
    { to: ROUTES.ADMIN, label: "En vivo", icon: Activity },
    { to: ROUTES.ADMIN_QR, label: "Código QR", icon: QrCode },
  ] },
  { title: "Equipo", items: [
    { to: ROUTES.ADMIN_EMPLEADOS, label: "Personas", icon: Users, also: [ROUTES.ADMIN_AUSENCIAS, ROUTES.ADMIN_LEGAJOS, ROUTES.ADMIN_RECIBOS, ROUTES.ADMIN_VACACIONES] },
    { to: ROUTES.ADMIN_REPORTES, label: "Reportes", icon: BarChart3 },
  ] },
  { title: "Configuración", items: [
    { to: ROUTES.ADMIN_TURNOS, label: "Turnos", icon: Clock },
    { to: ROUTES.ADMIN_UBICACIONES, label: "Ubicaciones", icon: MapPin },
    { to: ROUTES.ADMIN_SUSCRIPCION, label: "Plan", icon: CreditCard },
    { to: ROUTES.PERFIL, label: "Mi perfil", icon: User },
  ] },
];

const EMPLOYEE_GROUPS: Group[] = [
  { title: "Mi día", items: [
    { to: ROUTES.PANEL, label: "Inicio", icon: Home },
    { to: ROUTES.ESCANEAR, label: "Fichar", icon: ScanLine },
    { to: ROUTES.HISTORIAL, label: "Historial", icon: History },
  ] },
  { title: "Mis cosas", items: [
    { to: ROUTES.AUSENCIAS, label: "Faltas", icon: AlertTriangle },
    { to: ROUTES.VACACIONES, label: "Vacaciones", icon: Palmtree },
    { to: ROUTES.RECIBOS, label: "Recibos", icon: Receipt },
    { to: ROUTES.PERFIL_DOCUMENTOS, label: "Legajo", icon: FolderOpen },
    { to: ROUTES.PERFIL, label: "Mi perfil", icon: User },
  ] },
];

// Los cuatro destinos de la barra del celular; el resto queda en "Más".
const ADMIN_BAR = [ROUTES.PANEL, ROUTES.ADMIN, ROUTES.ADMIN_EMPLEADOS, ROUTES.ADMIN_REPORTES] as string[];
const EMPLOYEE_BAR = [ROUTES.PANEL, ROUTES.ESCANEAR, ROUTES.HISTORIAL, ROUTES.PERFIL] as string[];

const isActive = (item: Item, path: string) => path === item.to || !!item.also?.includes(path);

export function AppShell({ isAdmin, children }: { isAdmin: boolean; children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const groups = isAdmin ? ADMIN_GROUPS : EMPLOYEE_GROUPS;
  const items = groups.flatMap((g) => g.items);
  const bar = (isAdmin ? ADMIN_BAR : EMPLOYEE_BAR).map((to) => items.find((i) => i.to === to)!);
  const inMore = !bar.some((i) => isActive(i, pathname));

  const list = (onNavigate?: () => void) => groups.map((g) => (
    <div key={g.title} className="space-y-1">
      <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</p>
      {g.items.map((item) => (
        <Link key={item.to} to={item.to} onClick={onNavigate} aria-current={isActive(item, pathname) ? "page" : undefined}
          className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
            isActive(item, pathname) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted")}>
          <item.icon className="h-5 w-5 shrink-0" aria-hidden />
          {item.label}
        </Link>
      ))}
    </div>
  ));

  const tab = "flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium";

  return (
    <div className="lg:pl-60">
      <nav aria-label="Principal" className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-5 overflow-y-auto border-r border-border bg-card px-3 py-4 lg:flex">
        <Link to={ROUTES.PANEL} className="flex items-center gap-3 px-2">
          <span className="gradient-primary flex h-9 w-9 items-center justify-center rounded-lg">
            <QrCode className="h-5 w-5 text-primary-foreground" aria-hidden />
          </span>
          <span className="text-lg font-bold">Nomia</span>
        </Link>
        {list()}
      </nav>

      <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center" role="status" aria-label="Cargando"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
          {children}
        </Suspense>
      </div>

      <nav aria-label="Accesos rápidos" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {bar.map((item) => (
          <Link key={item.to} to={item.to} aria-current={isActive(item, pathname) ? "page" : undefined}
            className={cn(tab, isActive(item, pathname) ? "text-primary" : "text-muted-foreground")}>
            <item.icon className="h-5 w-5" aria-hidden />
            {item.label}
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(true)} className={cn(tab, inMore ? "text-primary" : "text-muted-foreground")}>
          <Menu className="h-5 w-5" aria-hidden />
          Más
        </button>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] space-y-5 overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Menú</SheetTitle>
            <SheetDescription className="sr-only">Todas las secciones de Nomia</SheetDescription>
          </SheetHeader>
          {list(() => setOpen(false))}
        </SheetContent>
      </Sheet>
    </div>
  );
}
