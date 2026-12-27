import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "@/integrations/supabase/client";

let handlerConfigured = false;

export function configureForegroundNotifications(): void {
  if (Platform.OS === "web" || handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function registerDevicePushToken(
  userId: string,
  organizationId: string | null,
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") return null;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Alertas Nomia",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const expoPushToken = tokenRes.data;
    if (!expoPushToken) return null;

    // Graceful upsert: silently ignored if migration 0011 isn't applied yet in cloud
    await supabase.from("device_push_tokens").upsert(
      {
        user_id: userId,
        organization_id: organizationId,
        expo_push_token: expoPushToken,
        platform: Platform.OS === "ios" ? "ios" : "android",
        device_name: Constants.deviceName ?? null,
        is_active: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "user_id,expo_push_token" },
    );

    return expoPushToken;
  } catch {
    return null;
  }
}
