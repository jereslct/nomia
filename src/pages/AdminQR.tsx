import { Seo } from "@/components/Seo";
import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, RefreshCw, Clock, Copy, Check, Loader2, Shield, MapPin, Timer, Maximize, Minimize, KeyRound, QrCode, CheckCircle2, Delete } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import QRCode from "react-qr-code";

interface LocationOption {
  id: string;
  name: string;
}

const DURATION_OPTIONS = [
  { value: 30, label: "30 segundos" },
  { value: 60, label: "1 minuto" },
  { value: 300, label: "5 minutos" },
] as const;

const AdminQR = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, isAdmin, loading } = useAuth();
  const [qrValue, setQrValue] = useState("");
  const [timeLeft, setTimeLeft] = useState(30);
  const [copied, setCopied] = useState(false);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingLocations, setIsLoadingLocations] = useState(true);
  const [durationSeconds, setDurationSeconds] = useState(30);
  const [kioskMode, setKioskMode] = useState(false);
  const [kioskTab, setKioskTab] = useState<"qr" | "pin">("qr");
  const [kioskPinInput, setKioskPinInput] = useState("");
  const [kioskSubmitting, setKioskSubmitting] = useState(false);
  const [kioskFeedback, setKioskFeedback] = useState<{ name: string; label: string; time: string } | null>(null);
  const [kioskExitPin, setKioskExitPin] = useState("");
  const [exitPinDialogOpen, setExitPinDialogOpen] = useState(false);
  const [exitPinAttempt, setExitPinAttempt] = useState("");
  const kioskContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate(ROUTES.PANEL);
    }
  }, [user, isAdmin, loading, navigate]);

  useEffect(() => {
    if (user && isAdmin) {
      initializeLocation();
    }
  }, [user, isAdmin]);

  const initializeLocation = async () => {
    if (!user) return;

    try {
      setIsLoadingLocations(true);

      let orgId: string | null = null;

      const { data: orgData } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      orgId = orgData?.id || null;

      // Fallback: admin added as a member of an organization they don't own
      if (!orgId) {
        const { data: memberData } = await supabase
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", user.id)
          .eq("status", "accepted")
          .limit(1)
          .maybeSingle();
        orgId = memberData?.organization_id || null;
      }

      if (!orgId) {
        toast({
          title: "Sin organización",
          description: "Creá una organización primero desde Gestión de Usuarios.",
          variant: "destructive",
        });
        setIsLoadingLocations(false);
        return;
      }

      const { data: activeLocations } = await supabase
        .from("locations")
        .select("id, name")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("created_at", { ascending: true });

      if (activeLocations && activeLocations.length > 0) {
        setLocations(activeLocations);
        setLocationId(activeLocations[0].id);
        generateSecureQR(activeLocations[0].id);
      } else {
        toast({
          title: "Sin ubicaciones",
          description: "Creá una ubicación primero desde Gestión de Ubicaciones.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error initializing location:", error);
      toast({
        title: "Error",
        description: "No se pudo inicializar la ubicación.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingLocations(false);
    }
  };

  const handleLocationChange = (newLocationId: string) => {
    setLocationId(newLocationId);
    setQrValue("");
    generateSecureQR(newLocationId, durationSeconds);
  };

  const generateSecureQR = useCallback(async (locId?: string, duration?: number) => {
    const targetLocationId = locId || locationId;
    const targetDuration = duration ?? durationSeconds;
    if (!targetLocationId || !user) return;

    setIsGenerating(true);

    try {
      const { data, error } = await supabase.functions.invoke("generate-secure-qr", {
        body: { location_id: targetLocationId, duration_seconds: targetDuration },
      });

      if (error) {
        console.error("Edge function error:", error);
        throw error;
      }

      if (!data?.success || !data?.qr_code) {
        throw new Error(data?.error || "No se pudo generar el código QR");
      }

      setQrValue(data.qr_code);
      setTimeLeft(data.expires_in_seconds ?? targetDuration);

      if (!kioskMode) {
        const durationLabel = DURATION_OPTIONS.find(d => d.value === targetDuration)?.label ?? `${targetDuration}s`;
        toast({
          title: "QR Generado",
          description: `Código seguro con validez de ${durationLabel}.`,
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo generar el código QR seguro.";
      console.error("Error generating secure QR:", error);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  }, [locationId, durationSeconds, user, kioskMode, toast]);

  useEffect(() => {
    if (!qrValue) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          generateSecureQR();
          return durationSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [qrValue, locationId, durationSeconds, generateSecureQR]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) {
      return `${mins}:${secs.toString().padStart(2, "0")}`;
    }
    return `${secs}s`;
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(qrValue);
    setCopied(true);
    toast({
      title: "Copiado",
      description: "Código copiado al portapapeles",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const getTimeColor = () => {
    const ratio = timeLeft / durationSeconds;
    if (ratio <= 0.33) return "text-destructive";
    if (ratio <= 0.66) return "text-warning";
    return "text-success";
  };

  const handleDurationChange = (value: string) => {
    const newDuration = parseInt(value, 10);
    setDurationSeconds(newDuration);
    setQrValue("");
    generateSecureQR(undefined, newDuration);
  };

  const toggleKioskMode = () => {
    const entering = !kioskMode;
    if (!entering && kioskExitPin.trim().length >= 4) {
      setExitPinAttempt("");
      setExitPinDialogOpen(true);
      return;
    }
    setKioskMode(entering);
    if (entering) {
      kioskContainerRef.current?.requestFullscreen?.().catch(() => {
        // Fullscreen not supported or denied, still show kiosk UI
      });
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const confirmExitKiosk = () => {
    if (exitPinAttempt === kioskExitPin) {
      setExitPinDialogOpen(false);
      setKioskMode(false);
      document.exitFullscreen?.().catch(() => {});
    } else {
      toast({ title: "PIN incorrecto", description: "Ingresá el PIN de encargado para salir.", variant: "destructive" });
    }
  };

  const handleKioskClockSubmit = async () => {
    if (!locationId || kioskPinInput.trim().length < 4) return;
    setKioskSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("kiosk-clock", {
        body: {
          location_id: locationId,
          identifier: kioskPinInput.trim(),
          desired_event: "auto",
          request_id: crypto.randomUUID(),
        },
      });

      if (error || !data?.success) {
        const msg =
          (data as { error?: string } | null)?.error ||
          "No se encontró un empleado con ese DNI o PIN en esta sucursal.";
        toast({ title: "No se pudo fichar", description: msg, variant: "destructive" });
        return;
      }

      const rec = data as { employee_name?: string; record_type?: string; recorded_at?: string };
      const label =
        rec.record_type === "entrada"
          ? "Entrada"
          : rec.record_type === "pausa_inicio"
            ? "Inicio de pausa"
            : rec.record_type === "pausa_fin"
              ? "Fin de pausa"
              : "Salida";
      const time = rec.recorded_at
        ? new Date(rec.recorded_at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        : "";
      setKioskFeedback({ name: rec.employee_name || "Empleado", label, time });
      setKioskPinInput("");
      setTimeout(() => setKioskFeedback(null), 3500);
    } finally {
      setKioskSubmitting(false);
    }
  };

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && kioskMode) {
        setKioskMode(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [kioskMode]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (kioskMode) {
    return (
      <div
        ref={kioskContainerRef}
        className="fixed inset-0 z-[100] bg-background flex flex-col items-center justify-center select-none"
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
          onClick={toggleKioskMode}
          aria-label="Salir de modo kiosko"
        >
          <Minimize className="w-6 h-6" />
        </Button>

        {locations.length > 0 && (
          <div className="absolute top-4 left-4 flex items-center gap-2 text-muted-foreground">
            <MapPin className="w-5 h-5" />
            <span className="text-sm font-medium">
              {locations.find(l => l.id === locationId)?.name}
            </span>
          </div>
        )}

        <div className="flex flex-col items-center gap-6 w-full max-w-md px-4">
          {/* Dual Mode Switch: Rotating QR vs DNI/PIN Backup */}
          <div className="flex gap-2 p-1 rounded-2xl bg-muted border border-border w-full">
            <Button
              type="button"
              variant={kioskTab === "qr" ? "default" : "ghost"}
              className="flex-1 gap-2"
              onClick={() => setKioskTab("qr")}
            >
              <QrCode className="w-4 h-4" />
              QR Dinámico
            </Button>
            <Button
              type="button"
              variant={kioskTab === "pin" ? "default" : "ghost"}
              className="flex-1 gap-2"
              onClick={() => setKioskTab("pin")}
            >
              <KeyRound className="w-4 h-4" />
              Sin celular (DNI/PIN)
            </Button>
          </div>

          {kioskTab === "qr" ? (
            <>
              <h1 className="text-2xl font-bold text-foreground text-center">Escaneá para registrar asistencia</h1>

              {qrValue ? (
                <div className="relative">
                  <div className="bg-card p-10 rounded-3xl shadow-2xl">
                    <QRCode
                      value={qrValue}
                      size={360}
                      style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                      bgColor="hsl(var(--card))"
                      fgColor="hsl(var(--foreground))"
                    />
                  </div>
                  <div className={`absolute -top-4 left-1/2 -translate-x-1/2 px-6 py-2 rounded-full bg-card shadow-lg border border-border flex items-center gap-2 ${getTimeColor()}`}>
                    <Clock className="w-5 h-5" />
                    <span className="font-mono font-bold text-xl">{formatTime(timeLeft)}</span>
                  </div>
                </div>
              ) : (
                <div className="w-[360px] h-[360px] flex items-center justify-center">
                  <Loader2 className="w-12 h-12 animate-spin text-primary" />
                </div>
              )}

              <div className="flex items-center gap-2 text-success">
                <Shield className="w-5 h-5" />
                <span className="text-sm font-medium">Auto-regeneración activa</span>
              </div>
            </>
          ) : (
            <div className="w-full space-y-4">
              {kioskFeedback ? (
                <div className="rounded-3xl bg-success/15 border border-success/40 p-8 text-center space-y-2">
                  <CheckCircle2 className="w-14 h-14 text-success mx-auto" />
                  <p className="text-2xl font-black text-success">¡Listo, {kioskFeedback.name}!</p>
                  <p className="text-base font-medium">{kioskFeedback.label} · {kioskFeedback.time}</p>
                </div>
              ) : (
                <>
                  <div className="text-center space-y-1">
                    <h1 className="text-2xl font-bold">Fichá con tu DNI o PIN</h1>
                    <p className="text-sm text-muted-foreground">Respaldo cuando te quedaste sin batería o datos</p>
                  </div>
                  <Input
                    value={kioskPinInput}
                    readOnly
                    placeholder="DNI o PIN (4 a 10 dígitos)"
                    className="h-14 text-center text-2xl font-mono tracking-widest"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                      <Button
                        key={digit}
                        type="button"
                        variant="outline"
                        className="h-14 text-xl font-bold"
                        onClick={() => setKioskPinInput((prev) => (prev.length < 12 ? prev + digit : prev))}
                      >
                        {digit}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      className="h-14 text-sm"
                      onClick={() => setKioskPinInput("")}
                    >
                      Limpiar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-14 text-xl font-bold"
                      onClick={() => setKioskPinInput((prev) => (prev.length < 12 ? prev + "0" : prev))}
                    >
                      0
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-14"
                      aria-label="Borrar"
                      onClick={() => setKioskPinInput((prev) => prev.slice(0, -1))}
                    >
                      <Delete className="w-5 h-5" />
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="hero"
                    size="xl"
                    className="w-full h-14 text-lg"
                    disabled={kioskSubmitting || kioskPinInput.length < 4}
                    onClick={handleKioskClockSubmit}
                  >
                    {kioskSubmitting ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
                    Registrar fichada
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        <Dialog open={exitPinDialogOpen} onOpenChange={setExitPinDialogOpen}>
          <DialogContent className="sm:max-w-xs">
            <DialogHeader>
              <DialogTitle>Salir del Modo Kiosko</DialogTitle>
              <DialogDescription>Ingresá el PIN de encargado para desbloquear la pantalla.</DialogDescription>
            </DialogHeader>
            <Input
              type="password"
              value={exitPinAttempt}
              onChange={(e) => setExitPinAttempt(e.target.value)}
              placeholder="PIN"
              className="text-center font-mono text-lg"
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setExitPinDialogOpen(false)}>Cancelar</Button>
              <Button onClick={confirmExitKiosk}>Salir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Gestión de QR — Nomia" description="Generá y administrá los códigos QR de asistencia." path="/admin/qr" noindex />
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center gap-4">
          <Button asChild variant="ghost" size="icon" className="lg:hidden">
            <Link to={ROUTES.PANEL} aria-label="Volver">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-bold text-lg">Código QR Seguro</h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-lg">
        <div className="space-y-6">
          {/* Location Selector */}
          {locations.length > 1 && (
            <Card className="glass-card">
              <CardContent className="pt-6 pb-4">
                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-muted-foreground" />
                  <Select value={locationId || ""} onValueChange={handleLocationChange}>
                    <SelectTrigger aria-label="Ubicación" className="flex-1">
                      <SelectValue placeholder="Seleccioná una ubicación" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.id}>
                          {loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          )}

          {locations.length === 1 && (
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <MapPin className="w-4 h-4" />
              <span className="text-sm">{locations[0].name}</span>
            </div>
          )}

          {/* Duration Selector */}
          <Card className="glass-card">
            <CardContent className="pt-6 pb-4">
              <div className="flex items-center gap-3">
                <Timer className="w-5 h-5 text-muted-foreground" />
                <Select value={String(durationSeconds)} onValueChange={handleDurationChange}>
                  <SelectTrigger aria-label="Duración del código" className="flex-1">
                    <SelectValue placeholder="Duración del código" />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATION_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Security Badge */}
          <div className="flex items-center justify-center gap-2 text-success">
            <Shield className="w-5 h-5" />
            <span className="text-sm font-medium">Código protegido</span>
          </div>

          {/* QR Card */}
          <Card className="glass-card overflow-hidden">
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-xl">Código de Asistencia</CardTitle>
              <CardDescription>
                Los empleados deben escanear este código para registrar su asistencia
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* QR Code Display */}
              <div className="flex justify-center">
                {qrValue ? (
                  <div className="relative">
                    <div className="bg-card p-6 rounded-3xl shadow-xl animate-pulse-glow">
                      <QRCode
                        value={qrValue}
                        size={280}
                        style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                        bgColor="hsl(var(--card))"
                        fgColor="hsl(var(--foreground))"
                      />
                    </div>
                    {/* Timer Badge */}
                    <div className={`absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-card shadow-lg border border-border flex items-center gap-2 ${getTimeColor()}`}>
                      <Clock className="w-4 h-4" />
                      <span className="font-mono font-bold">{formatTime(timeLeft)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-72 h-72 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={copyToClipboard}
                  disabled={!qrValue}
                  aria-label="Copiar"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copiar código
                    </>
                  )}
                </Button>
                <Button 
                  variant="hero" 
                  className="flex-1"
                  onClick={() => generateSecureQR()}
                  disabled={isGenerating}
                  aria-label="Regenerar QR"
                >
                  {isGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  Regenerar
                </Button>
              </div>

              {/* Kiosk Exit PIN (optional) */}
              <div className="space-y-1.5">
                <label htmlFor="kiosk-exit-pin" className="text-xs text-muted-foreground">
                  PIN de encargado para salir del Kiosko (opcional, 4+ dígitos)
                </label>
                <Input
                  id="kiosk-exit-pin"
                  type="password"
                  value={kioskExitPin}
                  onChange={(e) => setKioskExitPin(e.target.value)}
                  placeholder="Ej: 1234"
                  className="font-mono"
                />
              </div>

              {/* Kiosk Mode Button */}
              <Button
                variant="outline"
                className="w-full"
                onClick={toggleKioskMode}
                disabled={!qrValue}
              >
                <Maximize className="w-4 h-4" />
                Modo Kiosko (QR + Respaldo DNI/PIN)
              </Button>
            </CardContent>
          </Card>

          {/* Instructions */}
          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Seguridad Reforzada</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-sm text-muted-foreground space-y-2">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-success mt-2" />
                  El código se regenera automáticamente cada {DURATION_OPTIONS.find(d => d.value === durationSeconds)?.label}
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-success mt-2" />
                  Usa el modo kiosko para pantallas de registro permanente
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default AdminQR;
