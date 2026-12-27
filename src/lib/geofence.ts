export {
  calculateDistanceMeters,
  evaluatePosterScanVerification,
  parseStaticPosterQr,
  type FlagReason,
  type GpsReading,
  type ParsedStaticPosterQr,
  type VerificationStatus,
} from "../../supabase/functions/_shared/geofence";

export function formatFlagReasonLabel(reason: string | null | undefined): string {
  switch (reason) {
    case "sin_senal_gps":
      return "Sin señal GPS al fichar";
    case "precision_gps_baja":
      return "Precisión GPS baja";
    case "fuera_de_geocerca":
      return "Fuera del radio del local";
    case "sin_selfie_auditoria":
      return "Sin selfie de auditoría";
    default:
      return "Requiere revisión";
  }
}

export function buildStaticPosterPayload(locationId: string, token: string): string {
  return `nomia-static:${locationId}|${token}`;
}

/**
 * Requests a SINGLE foreground GPS reading (never background tracking, never watchPosition).
 * Times out quickly so employees are never stalled at the door.
 */
export function captureSingleGpsReading(timeoutMs = 2500): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (value: { lat: number; lng: number; accuracy: number } | null) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };

    const timer = setTimeout(() => finish(null), timeoutMs + 200);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        finish({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      () => {
        clearTimeout(timer);
        finish(null);
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      }
    );
  });
}
