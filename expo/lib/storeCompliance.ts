import { supabase } from "@/integrations/supabase/client";

// Apple Guideline 3.1.3(c) & Google Play Consumption-Only neutral messages.
// ZERO prices, plan tiers, upgrade buttons or external payment links allowed.
export const NEUTRAL_INACTIVE_ORG_TITLE = "Organización sin acceso activo";
export const NEUTRAL_INACTIVE_ORG_MESSAGE =
  "El acceso de tu organización no se encuentra activo en este momento. Comunicate con el administrador de tu empresa.";

export async function checkOrganizationMobileAccess(organizationId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("get_organization_access_status", {
      _org_id: organizationId,
    });
    if (error || !data) return true;
    const payload = data as { is_active?: boolean };
    if (typeof payload.is_active !== "boolean") return true;
    return payload.is_active;
  } catch {
    return true;
  }
}
