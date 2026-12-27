export type PlanCode = "inicial" | "pyme" | "cadena" | "mayorista";
export type BillingCycle = "monthly" | "annual";

export interface BillingPlan {
  code: PlanCode;
  name: string;
  subtitle: string;
  minEmployees: number;
  maxEmployees: number | null;
  monthlyPriceArs: number;
  annualPriceArs: number | null;
  extraEmployeeArs?: number;
  recommended?: boolean;
  highlights: string[];
}

export const TRIAL_DAYS = 30;

export const BILLING_PLANS: BillingPlan[] = [
  {
    code: "inicial",
    name: "Comercio Inicial",
    subtitle: "1 a 10 empleados activos",
    minEmployees: 1,
    maxEmployees: 10,
    monthlyPriceArs: 24900,
    annualPriceArs: 249000,
    highlights: [
      "QR dinámico + Cartel QR con GPS puntual",
      "Modo Kiosko respaldo (DNI/PIN + selfie)",
      "Motor LCT, Excel Bejerman y PDF firmable",
      "Recibos, faltas, vacaciones y legajo incluidos",
    ],
  },
  {
    code: "pyme",
    name: "PyME / Gastronomía",
    subtitle: "11 a 25 empleados activos",
    minEmployees: 11,
    maxEmployees: 25,
    monthlyPriceArs: 49900,
    annualPriceArs: 499000,
    recommended: true,
    highlights: [
      "Todo incluido sin módulos ocultos",
      "Turnos partidos, nocturnas y alerta 12h",
      "Sucursales y encargados ilimitados",
      "Soporte prioritario por WhatsApp en AR",
    ],
  },
  {
    code: "cadena",
    name: "Cadena / Multi-local",
    subtitle: "26 a 50 empleados activos",
    minEmployees: 26,
    maxEmployees: 50,
    monthlyPriceArs: 84900,
    annualPriceArs: 849000,
    highlights: [
      "Semáforo de apertura multi-sucursal",
      "Auditoría inmutable de correcciones",
      "Circular Art. 71 LCT y Kit equipo",
      "Exportación lista para estudio contable",
    ],
  },
  {
    code: "mayorista",
    name: "Mayorista / Franquicia",
    subtitle: "51+ empleados activos",
    minEmployees: 51,
    maxEmployees: null,
    monthlyPriceArs: 139000,
    annualPriceArs: null,
    extraEmployeeArs: 1100,
    highlights: [
      "Base hasta 50 + ARS 1.100 por empleado extra",
      "Acompañamiento de puesta en marcha",
      "Plan anual personalizado para franquicias",
      "Todas las funciones sin límites de sedes",
    ],
  },
];

export function formatArs(amount: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function recommendPlanForEmployeeCount(activeCount: number): BillingPlan {
  if (activeCount <= 10) return BILLING_PLANS[0];
  if (activeCount <= 25) return BILLING_PLANS[1];
  if (activeCount <= 50) return BILLING_PLANS[2];
  return BILLING_PLANS[3];
}

export function getPlanByCode(code: string): BillingPlan | undefined {
  return BILLING_PLANS.find((plan) => plan.code === code);
}

/**
 * Detects if the app is running inside a native iOS/Android shell (Expo / Capacitor / WebView).
 * Under Apple Guideline 3.1.3(c) and Google Play consumption-only policy, no pricing,
 * checkout buttons or payment links may be displayed inside native mobile shells.
 */
export function isNativeMobileShell(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    ReactNativeWebView?: unknown;
    __NOMIA_NATIVE_SHELL__?: boolean;
  };
  if (win.__NOMIA_NATIVE_SHELL__ === true) return true;
  if (typeof win.Capacitor?.isNativePlatform === "function" && win.Capacitor.isNativePlatform()) {
    return true;
  }
  if (win.ReactNativeWebView) return true;
  return false;
}
