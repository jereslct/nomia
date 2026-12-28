import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCode, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import QRCode from "react-qr-code";

interface Props {
  isAdmin: boolean;
  activeQrCode: string | null;
}

export function ActiveQrCard({ isAdmin, activeQrCode }: Props) {
  return (
    <>
      {/* Admin QR Preview */}
      {isAdmin && (
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg">QR Activo</CardTitle>
            <CardDescription>Código actual para escanear</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            {activeQrCode ? (
              <div className="bg-card p-4 rounded-2xl shadow-inner">
                <QRCode
                  value={activeQrCode}
                  size={160}
                  style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                />
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <QrCode className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No hay QR activo</p>
                <p className="text-xs">Generá uno desde Gestionar QR</p>
              </div>
            )}
            <Link to={ROUTES.ADMIN_QR} className="w-full mt-4">
              <Button variant="outline" size="sm" className="w-full">
                <Settings className="w-4 h-4 mr-2" />
                Gestionar QR
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}
    </>
  );
}
