import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const BIOMETRIC_PREF_KEY = "nomia.biometric.enabled";

export async function getBiometricSupport(): Promise<{ available: boolean; label: string }> {
  if (Platform.OS === "web") {
    return { available: false, label: "No disponible en web" };
  }
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const enrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
  if (!enrolled) {
    return { available: false, label: "Sin biometría configurada" };
  }
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const isFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  return {
    available: true,
    label: isFace ? "Face ID" : "Huella digital",
  };
}

export async function isBiometricEnabled(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const val = await SecureStore.getItemAsync(BIOMETRIC_PREF_KEY);
    return val === "1";
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (enabled) {
      await SecureStore.setItemAsync(BIOMETRIC_PREF_KEY, "1");
    } else {
      await SecureStore.deleteItemAsync(BIOMETRIC_PREF_KEY);
    }
  } catch {
    // Ignore storage failures silently
  }
}

export async function promptBiometricUnlock(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  const support = await getBiometricSupport();
  if (!support.available) return true;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Desbloquear Nomia",
    cancelLabel: "Usar contraseña",
    disableDeviceFallback: false,
  });
  return result.success;
}
