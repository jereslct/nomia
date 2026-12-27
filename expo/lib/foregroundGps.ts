import * as Location from "expo-location";
import type { OfflineGpsFix } from "@/lib/offlineQueue";

// Strictly foreground ("WhenInUse") single-shot location read for static poster QRs.
// Never requests background permission and never blocks clock-in on timeout/denial.
export async function readForegroundGpsOnce(timeoutMs: number = 2500): Promise<OfflineGpsFix | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      return null;
    }

    const posPromise = Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), timeoutMs);
    });

    const pos = await Promise.race([posPromise, timeoutPromise]);
    if (!pos) return null;

    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? 50,
    };
  } catch {
    return null;
  }
}
