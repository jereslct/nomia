// Apple Guideline 3.1.3(c) & Google Play Consumption-Only compliance helpers.
// Native mobile shells must NEVER display prices, plan tiers, upgrade buttons or payment links.

export const NEUTRAL_INACTIVE_ORG_TITLE = "Organización sin acceso activo";

export const NEUTRAL_INACTIVE_ORG_MESSAGE =
  "El acceso de tu organización no se encuentra activo en este momento. Comunicate con el administrador de tu empresa.";

const FORBIDDEN_BILLING_PATTERN =
  /(\$|ars\b|usd\b|mercado\s*pago|suscripci[oó]n|precio|\bplan(es)?\b|upgrade|pagar|checkout|facturaci[oó]n|tarjeta|https?:\/\/|www\.)/i;

export function containsForbiddenBillingCopy(text: string): boolean {
  return FORBIDDEN_BILLING_PATTERN.test(text);
}

export function evaluateMobileOrgAccess(
  rpcResult: { is_active?: boolean } | null | undefined,
  rpcError?: unknown,
): boolean {
  // Graceful degradation if migration 0011 RPC is not yet applied in cloud
  if (rpcError) return true;
  if (!rpcResult || typeof rpcResult.is_active !== "boolean") return true;
  return rpcResult.is_active;
}
