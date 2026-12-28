import { FieldError, fieldA11y } from "@/components/FieldError";
import { Seo } from "@/components/Seo";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  Check,
  CreditCard,
  Loader2,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  Ban,
} from "lucide-react";
import { ROUTES } from "@/lib/routes";
import { useAuth } from "@/hooks/useAuth";
import { useOrganizationId } from "@/hooks/useOrganizationId";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  BILLING_PLANS,
  TRIAL_DAYS,
  formatArs,
  isNativeMobileShell,
  recommendPlanForEmployeeCount,
  type BillingCycle,
  type PlanCode,
} from "@/lib/billingPlans";

interface SubscriptionRow {
  plan_code: PlanCode;
  billing_cycle: BillingCycle;
  status: "trialing" | "active" | "past_due" | "cancelled" | "paused";
  employee_limit: number;
  price_ars: number;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_until: string | null;
  cancellation_code: string | null;
}

const STATUS_META: Record<SubscriptionRow["status"], { label: string; className: string }> = {
  trialing: { label: "Prueba gratis activa", className: "bg-primary/10 text-primary border-primary/30" },
  active: { label: "Suscripción activa", className: "bg-success/10 text-success border-success/30" },
  past_due: { label: "Pago pendiente (5 días de gracia)", className: "bg-warning/10 text-warning border-warning/30" },
  paused: { label: "Pausada", className: "bg-muted text-muted-foreground" },
  cancelled: { label: "Dada de baja", className: "bg-destructive/10 text-destructive border-destructive/30" },
};

const AdminSubscription = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { organizationId, loading: orgLoading } = useOrganizationId();
  const { toast } = useToast();
  const nativeShell = isNativeMobileShell();

  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [payerEmail, setPayerEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [activeEmployeesCount, setActiveEmployeesCount] = useState(0);
  const [subscription, setSubscription] = useState<SubscriptionRow | null>(null);
  const [loadingSub, setLoadingSub] = useState(true);
  const [startingPlan, setStartingPlan] = useState<PlanCode | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(searchParams.get("baja") === "1");
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [lastCancelCode, setLastCancelCode] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || !isAdmin)) {
      navigate(ROUTES.PANEL);
    }
  }, [user, isAdmin, authLoading, navigate]);

  useEffect(() => {
    if (user?.email) setPayerEmail(user.email);
  }, [user?.email]);

  useEffect(() => {
    if (nativeShell || !organizationId || !isAdmin) {
      setLoadingSub(false);
      return;
    }

    const loadBillingState = async () => {
      setLoadingSub(true);
      try {
        const { count } = await supabase
          .from("organization_members")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "accepted");
        setActiveEmployeesCount(count || 1);

        // Use untyped table query wrapper because migration 0009 may not yet be applied in Lovable Cloud
        const dynamicClient = supabase as unknown as {
          from: (table: string) => {
            select: (cols: string) => {
              eq: (col: string, val: string) => {
                maybeSingle: () => Promise<{ data: SubscriptionRow | null; error: { message: string } | null }>;
              };
            };
          };
        };

        const { data, error } = await dynamicClient
          .from("organization_subscriptions")
          .select(
            "plan_code, billing_cycle, status, employee_limit, price_ars, trial_ends_at, current_period_end, grace_until, cancellation_code"
          )
          .eq("organization_id", organizationId)
          .maybeSingle();

        if (!error && data) {
          setSubscription(data);
          if (data.cancellation_code) setLastCancelCode(data.cancellation_code);
        } else {
          setSubscription(null);
        }
      } finally {
        setLoadingSub(false);
      }
    };

    void loadBillingState();
  }, [organizationId, isAdmin, nativeShell]);

  const handleSubscribe = async (planCode: PlanCode) => {
    if (!organizationId || !payerEmail.trim()) {
      setEmailError(payerEmail.trim() ? "" : "Completá el email de pago");
      toast({
        title: "Completá el email de pago",
        description: "Necesitamos el correo asociado a tu cuenta de Mercado Pago.",
        variant: "destructive",
      });
      return;
    }

    setStartingPlan(planCode);
    try {
      const { data, error } = await supabase.functions.invoke("mp-create-subscription", {
        body: {
          organization_id: organizationId,
          plan_code: planCode,
          billing_cycle: cycle,
          payer_email: payerEmail.trim(),
        },
      });

      if (error || !data?.init_point) {
        const msg =
          (data as { error?: string } | null)?.error ||
          "Mercado Pago todavía no está conectado en este entorno. Tu período de prueba sigue activo.";
        toast({ title: "No se pudo iniciar el checkout", description: msg, variant: "destructive" });
        return;
      }

      window.location.href = String(data.init_point);
    } catch {
      toast({
        title: "Error de conexión",
        description: "Intentá nuevamente en unos minutos.",
        variant: "destructive",
      });
    } finally {
      setStartingPlan(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!organizationId) return;
    setIsCancelling(true);
    try {
      const { data, error } = await supabase.functions.invoke("mp-cancel-subscription", {
        body: {
          organization_id: organizationId,
          reason: cancelReason.trim() || undefined,
        },
      });

      if (error || !data?.success) {
        const msg =
          (data as { error?: string } | null)?.error ||
          "No se pudo procesar la baja automática. Si todavía no activaste Mercado Pago, no se realiza ningún cobro.";
        toast({ title: "Aviso de baja", description: msg, variant: "destructive" });
        return;
      }

      const code = String((data as { confirmation_code?: string }).confirmation_code || "BAJA-OK");
      setLastCancelCode(code);
      setSubscription((prev) =>
        prev ? { ...prev, status: "cancelled", cancellation_code: code } : null
      );
      setCancelDialogOpen(false);
      toast({
        title: "Suscripción dada de baja",
        description: `Guardá tu comprobante: ${code}`,
      });
    } finally {
      setIsCancelling(false);
    }
  };

  // Apple 3.1.3(c) / Google Play safety: never show billing details inside native mobile shells
  if (nativeShell) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md w-full glass-card">
          <CardHeader>
            <CardTitle>Acceso de la organización</CardTitle>
            <CardDescription>
              La administración de la cuenta de tu empresa se realiza únicamente desde la plataforma web.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to={ROUTES.PANEL}>
              <Button variant="outline" className="w-full">Volver al panel</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (authLoading || orgLoading || loadingSub) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const recommended = recommendPlanForEmployeeCount(activeEmployeesCount);
  const currentStatus = subscription?.status ?? "trialing";
  const statusInfo = STATUS_META[currentStatus];

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="Plan y Suscripción — Nomia"
        description="Administrá el plan de tu organización en pesos por Mercado Pago y el Botón de Baja."
        path="/admin/suscripcion"
        noindex
      />
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center gap-4">
          <Button asChild variant="ghost" size="icon" className="lg:hidden">
            <Link to={ROUTES.PANEL} aria-label="Volver">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-bold text-lg">Plan y Suscripción (Solo Web Admin)</h1>
            <p className="text-xs text-muted-foreground">
              Los empleados nunca ven precios, planes ni enlaces de pago
            </p>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl space-y-8">
        {/* Current Status */}
        <Card className="glass-card">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-primary" />
                Estado de tu organización
              </CardTitle>
              <CardDescription>
                {activeEmployeesCount} empleado(s) activo(s) · Plan sugerido: <strong>{recommended.name}</strong>
              </CardDescription>
            </div>
            <Badge variant="outline" className={statusInfo.className}>
              {statusInfo.label}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {lastCancelCode && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/60 border border-border text-sm">
                <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
                <span>
                  Comprobante de baja registrado: <strong className="font-mono">{lastCancelCode}</strong>
                </span>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="mp-payer-email">Email de tu cuenta de Mercado Pago</Label>
                <Input
                  id="mp-payer-email"
                  {...fieldA11y("mp-payer-email", emailError)}
                  type="email"
                  value={payerEmail}
                  onChange={(e) => { setPayerEmail(e.target.value); setEmailError(""); }}
                  placeholder="dueno@tucomercio.com"
                />
                <FieldError id="mp-payer-email" message={emailError} />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={cycle === "monthly" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setCycle("monthly")}
                >
                  Mensual
                </Button>
                <Button
                  type="button"
                  variant={cycle === "annual" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setCycle("annual")}
                >
                  Anual (2 meses bonificados)
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Incluye {TRIAL_DAYS} días de prueba gratis sin tarjeta. Al activar un plan pago, Mercado Pago solicita tarjeta para débito automático mensual o anual en ARS.
            </p>
          </CardContent>
        </Card>

        {/* Plans Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {BILLING_PLANS.map((plan) => {
            const isRecommended = plan.code === recommended.code || plan.recommended;
            const showAnnual = cycle === "annual" && plan.annualPriceArs !== null;
            const priceLabel = showAnnual
              ? formatArs(plan.annualPriceArs!)
              : formatArs(plan.monthlyPriceArs);

            return (
              <Card
                key={plan.code}
                className={`glass-card flex flex-col ${isRecommended ? "border-primary ring-1 ring-primary/30" : ""}`}
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    {isRecommended && (
                      <Badge className="bg-primary text-primary-foreground text-xs">
                        <Sparkles className="w-3 h-3 mr-1" />
                        Sugerido
                      </Badge>
                    )}
                  </div>
                  <CardDescription>{plan.subtitle}</CardDescription>
                  <div className="pt-2">
                    <p className="text-2xl font-black tracking-tight">{priceLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      {showAnnual ? "por año (equiv. 10 meses)" : "por mes en ARS"}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-between gap-6">
                  <ul className="space-y-2 text-xs text-muted-foreground">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant={isRecommended ? "hero" : "outline"}
                    className="w-full"
                    disabled={startingPlan !== null}
                    onClick={() => handleSubscribe(plan.code)}
                  >
                    {startingPlan === plan.code ? (
                      <><Loader2 className="w-4 h-4 animate-spin mr-2" />Conectando...</>
                    ) : (
                      "Activar con Mercado Pago"
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Botón de Baja Legal AR */}
        <Card className="border-destructive/30 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <ShieldAlert className="w-5 h-5" />
              Botón de Baja de Suscripción
            </CardTitle>
            <CardDescription>
              Podés dar de baja el débito automático en cualquier momento desde acá, en un paso y con código de comprobante inmediato.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive hover:text-destructive-foreground"
              onClick={() => setCancelDialogOpen(true)}
            >
              <Ban className="w-4 h-4 mr-2" />
              Solicitar baja de mi suscripción
            </Button>
          </CardContent>
        </Card>
      </main>

      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Confirmás la baja de la suscripción?</AlertDialogTitle>
            <AlertDialogDescription>
              Se detendrán los cobros automáticos en Mercado Pago y recibirás un código de comprobante inmediato. No se borra tu historial ni tus legajos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="cancel-reason">Motivo (opcional)</Label>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Contanos brevemente si hubo algo que podamos mejorar..."
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Mantener mi cuenta</AlertDialogCancel>
            <AlertDialogAction
              disabled={isCancelling}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmCancel();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Confirmar baja
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminSubscription;
