import { describe, expect, it } from "vitest";
import {
  NEUTRAL_INACTIVE_ORG_MESSAGE,
  NEUTRAL_INACTIVE_ORG_TITLE,
  containsForbiddenBillingCopy,
  evaluateMobileOrgAccess,
} from "./mobileStoreCompliance";

describe("mobileStoreCompliance", () => {
  it("keeps neutral lock copy free of pricing, plan names, payment providers or URLs", () => {
    expect(containsForbiddenBillingCopy(NEUTRAL_INACTIVE_ORG_TITLE)).toBe(false);
    expect(containsForbiddenBillingCopy(NEUTRAL_INACTIVE_ORG_MESSAGE)).toBe(false);
  });

  it("detects forbidden billing terms accurately", () => {
    expect(containsForbiddenBillingCopy("Aboná ARS 24.900 por mes")).toBe(true);
    expect(containsForbiddenBillingCopy("Pagá con Mercado Pago")).toBe(true);
    expect(containsForbiddenBillingCopy("Visitá https://nomia.letschange.space")).toBe(true);
    expect(containsForbiddenBillingCopy("Renová tu plan")).toBe(true);
  });

  it("evaluates organization access RPC safely with graceful migration fallback", () => {
    expect(evaluateMobileOrgAccess({ is_active: true }, null)).toBe(true);
    expect(evaluateMobileOrgAccess({ is_active: false }, null)).toBe(false);
    expect(evaluateMobileOrgAccess(null, { message: "function does not exist" })).toBe(true);
    expect(evaluateMobileOrgAccess(undefined, null)).toBe(true);
  });
});
