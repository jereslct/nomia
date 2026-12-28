import { Seo } from "@/components/Seo";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Download, FileText, Loader2 } from "lucide-react";
import { usePayStubs } from "@/hooks/usePayStubs";
import { openStorageFile } from "@/lib/storageFiles";
import { toast } from "@/hooks/use-toast";


const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const PayStubs = () => {
  const { payStubs, loading, markAsDownloaded } = usePayStubs();

  const groupedByYear = useMemo(() => {
    const groups: Record<number, typeof payStubs> = {};
    for (const stub of payStubs) {
      if (!groups[stub.period_year]) {
        groups[stub.period_year] = [];
      }
      groups[stub.period_year].push(stub);
    }
    return Object.entries(groups)
      .sort(([a], [b]) => Number(b) - Number(a))
      .map(([year, stubs]) => ({
        year: Number(year),
        stubs: stubs.sort((a, b) => b.period_month - a.period_month),
      }));
  }, [payStubs]);

  const handleDownload = async (stub: (typeof payStubs)[0]) => {
    await markAsDownloaded(stub.id);
    const ok = await openStorageFile("pay-stubs", stub.file_url);
    if (!ok) {
      toast({
        title: "Error",
        description: "No se pudo abrir el recibo.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Mis recibos de sueldo — Nomia" description="Descargá tus recibos de sueldo." path="/recibos" noindex />
      <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8">
        <div className="flex items-center gap-3 mb-6">
          <Button asChild variant="ghost" size="icon" className="shrink-0">
            <Link to={ROUTES.PANEL} aria-label="Volver">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
              Mis Recibos de Sueldo
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Descargá tus recibos de sueldo mensuales
            </p>
          </div>
        </div>

        {payStubs.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="h-16 w-16 text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold text-muted-foreground mb-2">
                No hay recibos disponibles
              </h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Cuando tu empleador suba tus recibos de sueldo, aparecerán aquí
                para que puedas descargarlos.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-8">
            {groupedByYear.map(({ year, stubs }) => (
              <div key={year}>
                <h2 className="text-lg font-semibold text-foreground mb-3">
                  {year}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {stubs.map((stub) => (
                    <Card
                      key={stub.id}
                      className="hover:shadow-md transition-shadow"
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-semibold text-foreground">
                                {MONTH_NAMES[stub.period_month - 1]}
                              </span>
                              {stub.downloaded_at ? (
                                <Badge
                                  variant="secondary"
                                  className="bg-success/10 text-success text-xs"
                                >
                                  Descargado
                                </Badge>
                              ) : (
                                <Badge className="bg-primary/10 text-primary text-xs">
                                  Nuevo
                                </Badge>
                              )}
                            </div>
                            <p
                              className="text-sm text-muted-foreground truncate"
                              title={stub.file_name}
                            >
                              {stub.file_name}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Subido el{" "}
                              {new Date(stub.created_at).toLocaleDateString(
                                "es-AR"
                              )}
                            </p>
                          </div>
                          <Button aria-label="Descargar recibo"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownload(stub)}
                            className="shrink-0"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PayStubs;
