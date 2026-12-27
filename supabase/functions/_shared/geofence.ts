export type VerificationStatus = "verified" | "flagged" | "approved" | "rejected";
export type FlagReason =
  | "sin_senal_gps"
  | "precision_gps_baja"
  | "fuera_de_geocerca"
  | "sin_selfie_auditoria";

export interface GpsReading {
  lat: number;
  lng: number;
  accuracy: number;
}

export interface ParsedStaticPosterQr {
  locationId: string;
  token: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseStaticPosterQr(raw: string): ParsedStaticPosterQr | null {
  if (!raw.startsWith("nomia-static:")) return null;
  const payload = raw.slice("nomia-static:".length);
  const parts = payload.split("|");
  if (parts.length !== 2) return null;
  const [locationId, token] = parts;
  if (!UUID_RE.test(locationId) || !token || token.length < 16 || token.length > 128) {
    return null;
  }
  return { locationId, token };
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Evaluates a static printed QR poster check-in.
 * Core product rule: NEVER blocks an employee when GPS or signal fails.
 * Returns `flagged` with a clear reason so the manager can approve in 1 tap.
 */
export function evaluatePosterScanVerification(params: {
  branchLat: number | null;
  branchLng: number | null;
  radiusMeters: number;
  requireSelfie: boolean;
  gps: GpsReading | null;
  selfiePath: string | null;
  maxAcceptableAccuracyMeters?: number;
}): {
  status: VerificationStatus;
  flagReason: FlagReason | null;
  distanceMeters: number | null;
} {
  const maxAccuracy = params.maxAcceptableAccuracyMeters ?? 120;

  if (!params.gps || !Number.isFinite(params.gps.lat) || !Number.isFinite(params.gps.lng)) {
    return {
      status: "flagged",
      flagReason: "sin_senal_gps",
      distanceMeters: null,
    };
  }

  let distanceMeters: number | null = null;
  if (
    params.branchLat !== null &&
    params.branchLng !== null &&
    Number.isFinite(params.branchLat) &&
    Number.isFinite(params.branchLng)
  ) {
    distanceMeters = calculateDistanceMeters(
      params.branchLat,
      params.branchLng,
      params.gps.lat,
      params.gps.lng
    );
  }

  if (params.gps.accuracy > maxAccuracy) {
    return {
      status: "flagged",
      flagReason: "precision_gps_baja",
      distanceMeters,
    };
  }

  if (distanceMeters !== null && distanceMeters > params.radiusMeters) {
    return {
      status: "flagged",
      flagReason: "fuera_de_geocerca",
      distanceMeters,
    };
  }

  if (params.requireSelfie && !params.selfiePath) {
    return {
      status: "flagged",
      flagReason: "sin_selfie_auditoria",
      distanceMeters,
    };
  }

  return {
    status: "verified",
    flagReason: null,
    distanceMeters,
  };
}
