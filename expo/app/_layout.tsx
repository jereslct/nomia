import React, { useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AuthProvider, useAuth } from "@/lib/authContext";
import {
  NEUTRAL_INACTIVE_ORG_MESSAGE,
  NEUTRAL_INACTIVE_ORG_TITLE,
} from "@/lib/storeCompliance";
import { TOUCH } from "@/components/ui";
import { theme } from "@/lib/theme";

function AppGate() {
  const {
    user,
    isAdmin,
    loading,
    biometricLocked,
    orgAccessActive,
    pendingOfflineCount,
    syncingOffline,
    viewAsEmployee,
    unlockWithBiometrics,
    syncOfflineNow,
    signOut,
  } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const top = segments[0];

    if (!user) {
      if (top !== "login") {
        router.replace("/login");
      }
      return;
    }

    if (biometricLocked || !orgAccessActive) return;

    const shouldBeAdmin = isAdmin && !viewAsEmployee;
    if (top === "login" || !top) {
      router.replace(shouldBeAdmin ? "/(admin)/hoy" : "/(employee)/fichar");
    } else if (shouldBeAdmin && top === "(employee)") {
      router.replace("/(admin)/hoy");
    } else if (!shouldBeAdmin && top === "(admin)") {
      router.replace("/(employee)/fichar");
    }
  }, [loading, user, isAdmin, biometricLocked, orgAccessActive, viewAsEmployee, segments, router]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} aria-label="Cargando Nomia" />
        <Text style={styles.loadingText}>Cargando Nomia...</Text>
      </View>
    );
  }

  if (user && biometricLocked) {
    return (
      <SafeAreaView style={styles.center}>
        <View style={styles.gateCard}>
          <Ionicons aria-hidden name="finger-print" size={56} color={theme.primary} />
          <Text role="heading" style={styles.gateTitle}>Sesión protegida</Text>
          <Text style={styles.gateText}>
            Confirmá tu identidad para ingresar rápido y fichar en segundos.
          </Text>
          <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={() => unlockWithBiometrics()}>
            <Ionicons aria-hidden name="lock-open-outline" size={18} color={theme.onPrimary} />
            <Text style={styles.primaryBtnText}>Desbloquear con biometría</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.ghostBtn} onPress={() => signOut()}>
            <Text style={styles.ghostBtnText}>Usar otra cuenta</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Neutral B2B lock screen (Apple 3.1.3(c) / Google Play consumption-only: ZERO prices or links)
  if (user && !orgAccessActive) {
    return (
      <SafeAreaView style={styles.center}>
        <View style={styles.gateCard}>
          <Ionicons aria-hidden name="business-outline" size={52} color={theme.warning} />
          <Text role="heading" style={styles.gateTitle}>{NEUTRAL_INACTIVE_ORG_TITLE}</Text>
          <Text style={styles.gateText}>{NEUTRAL_INACTIVE_ORG_MESSAGE}</Text>
          <Pressable accessibilityRole="button" style={styles.secondaryBtn} onPress={() => signOut()}>
            <Text style={styles.secondaryBtnText}>Cerrar sesión</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {user && pendingOfflineCount > 0 ? (
        <SafeAreaView edges={["top"]} style={styles.bannerWrap}>
          <Pressable accessibilityRole="button" aria-live="polite" style={styles.banner} onPress={() => syncOfflineNow()}>
            <Ionicons aria-hidden
              name={syncingOffline ? "sync-outline" : "cloud-offline-outline"}
              size={16}
              color={theme.warning}
            />
            <Text style={styles.bannerText}>
              {syncingOffline
                ? "Enviando fichadas guardadas..."
                : `${pendingOfflineCount} fichada(s) guardada(s) sin conexión · Tocá para reintentar`}
            </Text>
          </Pressable>
        </SafeAreaView>
      ) : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(employee)" />
        <Stack.Screen name="(admin)" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <AppGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  center: {
    flex: 1,
    backgroundColor: theme.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: { color: theme.muted, marginTop: 12, fontSize: 15 },
  gateCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 28,
    alignItems: "center",
    gap: 14,
  },
  gateTitle: { color: theme.text, fontSize: 21, fontWeight: "700", textAlign: "center" },
  gateText: { color: theme.muted, fontSize: 14, textAlign: "center", lineHeight: 20 },
  primaryBtn: {
    minHeight: TOUCH,
    marginTop: 8,
    width: "100%",
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 15 },
  secondaryBtn: {
    minHeight: TOUCH,
    marginTop: 8,
    width: "100%",
    backgroundColor: theme.surface,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
  },
  secondaryBtnText: { color: theme.text, fontWeight: "600", fontSize: 15 },
  ghostBtn: { minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8 },
  ghostBtnText: { color: theme.muted, fontSize: 14 },
  bannerWrap: { backgroundColor: theme.warningSoft },
  banner: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: theme.warningSoft,
  },
  bannerText: { color: theme.warning, fontSize: 12, fontWeight: "600" },
});
