import { Seo } from "@/components/Seo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  QrCode,
  ShieldCheck,
  Clock,
  Store,
  Smartphone,
  ArrowRight,
  Sparkles,
  FileSpreadsheet,
  Check,
  X,
  Scale,
  FolderOpen,
  WifiOff,
  Lock,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { BILLING_PLANS, TRIAL_DAYS, formatArs, isNativeMobileShell } from "@/lib/billingPlans";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";

const painPoints = [
  {
    title: "El huellero no lee el dedo",
    description:
      "En cocina, panadería o depósito la huella falla con humedad, grasa o harina y termina en un cuaderno lleno de tachones.",
  },
  {
    title: "El famoso 'fichame vos'",
    description:
      "Una foto del QR o pasarle el PIN a un compañero rompe la confianza. Necesitás un control real sin comprar equipos caros.",
  },
  {
    title: "El viernes de fin de mes",
    description:
      "Horas contando planillas arrugadas y audios de WhatsApp para calcular extras 50% y 100% antes de mandar al contador.",
  },
];

const features = [
  {
    icon: ShieldCheck,
    title: "2 modos antifraude sin bloquear",
    description:
      "Elegí por local: QR dinámico rotativo en tablet/caja, o cartel QR impreso + GPS puntual + selfie. Si falla la señal, registra 'Fichada con alerta' para aprobar en 1 toque.",
  },
  {
    icon: WifiOff,
    title: "Respaldo sin batería ni datos",
    description:
      "Modo Kiosko en el local con DNI/PIN o QR personal + selfie de auditoría para empleados que llegan sin celular o sin señal.",
  },
  {
    icon: Scale,
    title: "Motor Laboral Argentino (LCT)",
    description:
      "8h/48h, extras al 50% y 100% (sábados post-13h, domingos y feriados AR), nocturnas (21–06h), descanso de 12h, Excel para Bejerman y PDF firmable.",
  },
  {
    icon: FolderOpen,
    title: "Carpeta de RRHH incluida",
    description:
      "Recibos de sueldo, certificados médicos, faltas, vacaciones y legajo digital incluidos en el mismo abono, sin módulos ocultos.",
  },
  {
    icon: Lock,
    title: "Privacidad real (Ley 25.326)",
    description:
      "Ubicación solo 1 segundo al fichar con cartel QR. Cero rastreo 24/7, cero micrófono y Portal del Empleado para ver sus propias horas.",
  },
  {
    icon: Store,
    title: "Multi-sucursal y alertas",
    description:
      "Vista 'Hoy en mi local' en tiempo real, semáforo de apertura por sede, olvidos de salida e historial inmutable de auditoría.",
  },
];

const comparisonRows = [
  {
    label: "Costo inicial de hardware",
    nomia: "$0 (celular o cartel A4)",
    biometric: "Alto (equipo + instalación)",
    paper: "$0",
  },
  {
    label: "Falla por harina, grasa o humedad",
    nomia: "Nunca",
    biometric: "Frecuente",
    paper: "No aplica",
  },
  {
    label: "Antifraude (capturas / 'fichame vos')",
    nomia: "QR HMAC o GPS + selfie",
    biometric: "Medio",
    paper: "Nulo",
  },
  {
    label: "Extras AR (50/100%, feriados, Bejerman)",
    nomia: "Incluido nativo",
    biometric: "Software pago aparte",
    paper: "Manual",
  },
  {
    label: "Recibos, faltas, vacaciones y legajo",
    nomia: "Todo incluido",
    biometric: "No",
    paper: "No",
  },
];

const faqs = [
  {
    q: "¿Tengo que comprar una tablet?",
    a: "No. En modo Cartel QR solo imprimís una hoja A4 y la pegás en el local. Si ya tenés tablet o PC en caja, podés activar el QR rotativo y el respaldo con DNI/PIN.",
  },
  {
    q: "¿Mis empleados van a sentir que los rastrean?",
    a: "No. Nomia nunca pide ubicación en segundo plano ni micrófono. Además entregamos el Kit Cero Conflicto (mensaje para WhatsApp y Circular Art. 71 LCT).",
  },
  {
    q: "¿Sirve para turnos partidos y locales que cierran tarde?",
    a: "Sí. Soporta entrada, inicio de pausa, fin de pausa y salida, y usa hora argentina (ART) para que cerrar después de las 21:00 o de medianoche nunca rompa el fichaje.",
  },
  {
    q: "¿Cómo funciona la prueba gratis y la baja?",
    a: `Probás ${TRIAL_DAYS} días gratis sin tarjeta. Luego elegís tu tramo en pesos por Mercado Pago web y podés darte de baja en 1 clic desde el Botón de Baja.`,
  },
];

const Index = () => {
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  // Apple 3.1.3(c) / Google Play compliance: never show pricing page inside native mobile shells
  if (isNativeMobileShell()) {
    return <Navigate to={ROUTES.ACCESO} replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <Seo
        title="Nomia — Reloj laboral sin hardware para comercios en Argentina"
        description="Control de asistencia por QR antifraude para PyMEs y comercios de 5 a 50 empleados. Motor Laboral LCT, Excel Bejerman, PDF firmable y RRHH incluido."
        path="/"
      />
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-background/70 backdrop-blur-2xl border-b border-border/30">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
              <QrCode className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-black text-lg tracking-tight">Nomia</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#funcionalidades" className="hover:text-foreground transition-colors">Funciones</a>
            <a href="#comparativa" className="hover:text-foreground transition-colors">Comparativa</a>
            <a href="#planes" className="hover:text-foreground transition-colors">Planes en ARS</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to={ROUTES.ACCESO}>
              <Button variant="ghost" size="sm">Ingresar</Button>
            </Link>
            <Link to={`${ROUTES.ACCESO}?mode=signup`}>
              <Button variant="hero" size="sm">Probar gratis</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section ref={heroRef} className="relative flex items-center justify-center overflow-hidden pt-28 pb-16 md:pb-20">
        <motion.div style={{ y: heroY, opacity: heroOpacity }} className="absolute inset-0">
          <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-background" />
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-primary/5 blur-[120px]" />
        </motion.div>

        <div className="relative z-10 container mx-auto px-6 text-center space-y-6 max-w-4xl">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border/50 bg-card/60 backdrop-blur-sm text-xs sm:text-sm font-medium text-muted-foreground">
              <Sparkles className="w-4 h-4 text-primary" />
              Control horario sin hardware · Comercios y PyMEs de 5 a 50 empleados
            </div>

            <h1 className="text-4xl md:text-6xl font-black tracking-tighter leading-[0.95] text-balance">
              El reloj laboral que no se rompe, no se trampea y{" "}
              <span className="text-gradient">tu equipo <span className="whitespace-nowrap">no odia</span></span>
            </h1>

            <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Reemplazá el reloj de huella y la planilla de papel con un QR en tu local. Controlá entradas, turnos partidos, horas extras de la LCT y mandale el Excel listo para Bejerman a tu contador en un clic.
            </p>
          </motion.div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to={`${ROUTES.ACCESO}?mode=signup`}>
              <Button variant="hero" size="xl" className="group w-full sm:w-auto">
                Probar {TRIAL_DAYS} días gratis (sin tarjeta)
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
            <a href="#planes">
              <Button variant="outline" size="xl" className="w-full sm:w-auto">
                Ver planes en ARS
              </Button>
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-success" />Sin hardware ni cables</span>
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-success" />Cero GPS 24/7</span>
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-success" />Cobro en pesos vía Mercado Pago</span>
          </div>
        </div>
      </section>

      {/* Pain Points */}
      <section className="py-12 px-6 bg-card/40">
        <div className="container mx-auto max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {painPoints.map((p) => (
              <div key={p.title} className="rounded-2xl border border-border/50 bg-card p-6 space-y-2">
                <p className="text-sm font-black tracking-tight">{p.title}</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{p.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="funcionalidades" className="py-16 px-6">
        <div className="container mx-auto max-w-6xl space-y-10">
          <div className="text-center space-y-2">
            <p className="text-sm font-bold text-primary uppercase tracking-[0.2em]">Todo incluido</p>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Diseñado para la realidad de Argentina</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => (
              <div key={f.title} className="glass-card rounded-2xl p-6 hover-lift space-y-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
                  <f.icon className="w-5 h-5 text-primary-foreground" strokeWidth={1.8} />
                </div>
                <h3 className="text-lg font-black tracking-tight">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section id="comparativa" className="py-16 px-6 bg-card/40">
        <div className="container mx-auto max-w-5xl space-y-8">
          <div className="text-center space-y-2">
            <p className="text-sm font-bold text-primary uppercase tracking-[0.2em]">Comparativa</p>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">¿Por qué cambiar el reloj de huella o el papel?</h2>
          </div>
          <div className="rounded-2xl border border-border overflow-x-auto bg-card" tabIndex={0} role="region" aria-label="Comparativa">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="p-4 text-left font-bold">Criterio</th>
                  <th className="p-4 text-left font-black text-primary">Nomia</th>
                  <th className="p-4 text-left font-semibold text-muted-foreground">Reloj biométrico</th>
                  <th className="p-4 text-left font-semibold text-muted-foreground">Papel / Excel</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="border-b border-border/60 last:border-0">
                    <td className="p-4 font-medium">{row.label}</td>
                    <td className="p-4 font-semibold text-success">
                      <span className="inline-flex items-center gap-1.5"><Check className="w-4 h-4 shrink-0" />{row.nomia}</span>
                    </td>
                    <td className="p-4 text-muted-foreground">{row.biometric}</td>
                    <td className="p-4 text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><X className="w-4 h-4 shrink-0 opacity-60" />{row.paper}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Pricing ARS */}
      <section id="planes" className="py-16 px-6">
        <div className="container mx-auto max-w-6xl space-y-10">
          <div className="text-center space-y-2">
            <p className="text-sm font-bold text-primary uppercase tracking-[0.2em]">Precios claros en ARS</p>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Sin módulos ocultos, por empleados activos</h2>
            <p className="text-sm text-muted-foreground max-w-xl mx-auto">
              Todos los tramos incluyen asistencia QR, antifraude, Motor Laboral LCT, exportación Bejerman, PDF firmable y la carpeta de RRHH completa. {TRIAL_DAYS} días gratis sin tarjeta.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {BILLING_PLANS.map((plan) => (
              <div
                key={plan.code}
                className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 bg-card ${
                  plan.recommended ? "border-primary ring-2 ring-primary/20 shadow-lg" : "border-border"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-black text-base">{plan.name}</h3>
                    {plan.recommended && <Badge className="text-xs">Recomendado</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{plan.subtitle}</p>
                  <div className="pt-1">
                    <p className="text-3xl font-black tracking-tight">{formatArs(plan.monthlyPriceArs)}</p>
                    <p className="text-xs text-muted-foreground">
                      por mes {plan.annualPriceArs ? `· ${formatArs(plan.annualPriceArs)}/año` : "· + ARS 1.100/emp extra"}
                    </p>
                  </div>
                  <ul className="space-y-2 pt-2 text-xs text-muted-foreground">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link to={`${ROUTES.ACCESO}?mode=signup`}>
                  <Button variant={plan.recommended ? "hero" : "outline"} className="w-full">
                    Empezar {TRIAL_DAYS} días gratis
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-12 px-6 bg-card/40">
        <div className="container mx-auto max-w-4xl space-y-6">
          <h2 className="text-2xl md:text-3xl font-black text-center">Preguntas frecuentes</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-2xl border border-border/50 bg-card p-5 space-y-2">
                <h3 className="font-bold text-sm">{f.q}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-6">
        <div className="container mx-auto max-w-4xl">
          <div className="relative rounded-[2rem] overflow-hidden">
            <div className="absolute inset-0 gradient-primary" />
            <div className="relative p-8 md:p-12 text-center space-y-4">
              <h2 className="text-2xl md:text-4xl font-black tracking-tight text-primary-foreground leading-tight">
                Poné Nomia andando en tu local hoy en 10 minutos
              </h2>
              <p className="text-primary-foreground/85 max-w-lg mx-auto text-sm md:text-base">
                Incluye el Cartel QR listo para imprimir, la Circular Art. 71 LCT y el mensaje de WhatsApp para tu equipo.
              </p>
              <Link to={`${ROUTES.ACCESO}?mode=signup`}>
                <Button size="xl" className="bg-background text-foreground hover:bg-background/90 shadow-2xl font-bold mt-2">
                  Probar {TRIAL_DAYS} días gratis
                  <ArrowRight className="w-5 h-5" />
                </Button>
              </Link>
              <div className="flex flex-wrap justify-center gap-4 pt-2 text-xs text-primary-foreground/80">
                <span className="inline-flex items-center gap-1"><Smartphone className="w-3.5 h-3.5" />iOS, Android y Web</span>
                <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />Turnos partidos y nocturnos</span>
                <span className="inline-flex items-center gap-1"><FileSpreadsheet className="w-3.5 h-3.5" />Excel Bejerman</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-6 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-3 text-foreground">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <QrCode className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-bold">Nomia</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            <span>© 2026 Nomia · Control horario PyME Argentina</span>
            <Link to={`${ROUTES.ADMIN_SUSCRIPCION}?baja=1`} className="underline hover:text-foreground">
              Botón de Baja
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
