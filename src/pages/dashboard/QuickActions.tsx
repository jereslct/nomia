import { Card, CardContent } from "@/components/ui/card";
import { QrCode, ScanLine, History, Users, ChevronRight, BarChart3, MapPin, ClipboardList, FolderOpen, Receipt, Palmtree, AlertTriangle, CreditCard } from "lucide-react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { isNativeMobileShell } from "@/lib/billingPlans";

interface Props {
  isAdmin: boolean;
}

export function QuickActions({ isAdmin }: Props) {
  return (
    <>
      {/* Quick Actions - Full Width */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:hidden">
        {isAdmin ? (
          <>
            <Link to={ROUTES.ADMIN_QR}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
                    <QrCode className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Generar QR</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Mostrar código para escanear</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.ADMIN_EMPLEADOS}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                    <Users className="w-5 h-5 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Empleados</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Altas, faltas, legajos y más</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.ADMIN_UBICACIONES}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                    <MapPin className="w-5 h-5 text-success" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Ubicaciones</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Gestionar sedes</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.ADMIN}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                    <span className="w-4 h-4 rounded-full bg-destructive animate-pulse" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">En vivo</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Quién está hoy</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.ADMIN_REPORTES}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <BarChart3 className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Reportes</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Estadísticas y reportes</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.ADMIN} state={{ openManualRegister: true }}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
                    <ClipboardList className="w-5 h-5 text-warning" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Registro Manual</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Fichar asistencia manualmente</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            {!isNativeMobileShell() && (
              <Link to={ROUTES.ADMIN_SUSCRIPCION}>
                <Card className="glass-card hover-lift cursor-pointer group h-full">
                  <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <CreditCard className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold">Plan y Suscripción</h3>
                      <p className="hidden sm:block text-sm text-muted-foreground">Mercado Pago y Botón de Baja</p>
                    </div>
                    <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                  </CardContent>
                </Card>
              </Link>
            )}
          </>
        ) : (
          <>
            <Link to={ROUTES.ESCANEAR} className="col-span-2">
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center animate-pulse-glow">
                    <ScanLine className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Escanear QR</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Marcar entrada o salida</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.HISTORIAL}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                    <History className="w-5 h-5 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Historial</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Ver mis registros</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.AUSENCIAS}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Mis Faltas</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Ver y justificar ausencias</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.PERFIL_DOCUMENTOS}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <FolderOpen className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Mi Legajo</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Documentos personales</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.RECIBOS}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                    <Receipt className="w-5 h-5 text-success" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Mis Recibos</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Recibos de sueldo</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
            <Link to={ROUTES.VACACIONES}>
              <Card className="glass-card hover-lift cursor-pointer group h-full">
                <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Palmtree className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">Vacaciones</h3>
                    <p className="hidden sm:block text-sm text-muted-foreground">Solicitar y ver estado</p>
                  </div>
                  <ChevronRight className="hidden sm:block w-5 h-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          </>
        )}
      </div>
    </>
  );
}
