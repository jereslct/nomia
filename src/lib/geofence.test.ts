import { describe, expect, it } from "vitest";
import {
  buildStaticPosterPayload,
  calculateDistanceMeters,
  evaluatePosterScanVerification,
  formatFlagReasonLabel,
  parseStaticPosterQr,
} from "./geofence";

describe("geofence (non-blocking poster QR verification)", () => {
  const locId = "11111111-2222-3333-4444-555555555555";
  const token = "a1b2c3d4e5f6g7h8i9j0k1l2";

  it("parses valid nomia-static poster QR and rejects malformed strings", () => {
    const payload = buildStaticPosterPayload(locId, token);
    expect(parseStaticPosterQr(payload)).toEqual({ locationId: locId, token });
    expect(parseStaticPosterQr("nomia:other")).toBeNull();
    expect(parseStaticPosterQr("nomia-static:bad-uuid|short")).toBeNull();
  });

  it("computes Haversine distance accurately in meters", () => {
    // Córdoba centro ~20m apart
    const dist = calculateDistanceMeters(-31.4167, -64.1833, -31.41688, -64.1833);
    expect(dist).toBeGreaterThan(15);
    expect(dist).toBeLessThan(25);
  });

  it("verifies a check-in inside radius with good accuracy and selfie", () => {
    const result = evaluatePosterScanVerification({
      branchLat: -31.4167,
      branchLng: -64.1833,
      radiusMeters: 100,
      requireSelfie: true,
      gps: { lat: -31.4168, lng: -64.1833, accuracy: 20 },
      selfiePath: "org/user/selfie.jpg",
    });

    expect(result.status).toBe("verified");
    expect(result.flagReason).toBeNull();
    expect(result.distanceMeters).not.toBeNull();
  });

  it("flags (never blocks) when GPS signal is missing or times out", () => {
    const result = evaluatePosterScanVerification({
      branchLat: -31.4167,
      branchLng: -64.1833,
      radiusMeters: 100,
      requireSelfie: true,
      gps: null,
      selfiePath: "org/user/selfie.jpg",
    });

    expect(result.status).toBe("flagged");
    expect(result.flagReason).toBe("sin_senal_gps");
    expect(result.distanceMeters).toBeNull();
  });

  it("flags when GPS accuracy is too coarse or user is outside geofence", () => {
    const lowAcc = evaluatePosterScanVerification({
      branchLat: -31.4167,
      branchLng: -64.1833,
      radiusMeters: 100,
      requireSelfie: false,
      gps: { lat: -31.4167, lng: -64.1833, accuracy: 250 },
      selfiePath: null,
    });
    expect(lowAcc.status).toBe("flagged");
    expect(lowAcc.flagReason).toBe("precision_gps_baja");

    const farAway = evaluatePosterScanVerification({
      branchLat: -31.4167,
      branchLng: -64.1833,
      radiusMeters: 100,
      requireSelfie: false,
      gps: { lat: -31.42, lng: -64.1833, accuracy: 15 },
      selfiePath: null,
    });
    expect(farAway.status).toBe("flagged");
    expect(farAway.flagReason).toBe("fuera_de_geocerca");
    expect(farAway.distanceMeters!).toBeGreaterThan(300);
  });

  it("flags when selfie is required but missing and formats human labels", () => {
    const noSelfie = evaluatePosterScanVerification({
      branchLat: -31.4167,
      branchLng: -64.1833,
      radiusMeters: 100,
      requireSelfie: true,
      gps: { lat: -31.4167, lng: -64.1833, accuracy: 15 },
      selfiePath: null,
    });

    expect(noSelfie.status).toBe("flagged");
    expect(noSelfie.flagReason).toBe("sin_selfie_auditoria");
    expect(formatFlagReasonLabel(noSelfie.flagReason)).toBe("Sin selfie de auditoría");
  });
});
