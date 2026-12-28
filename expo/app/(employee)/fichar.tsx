import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import { readForegroundGpsOnce } from "@/lib/foregroundGps";
import { formatArTime, formatRecordTypeLabel } from "@/lib/laborSummary";
import {
  type AttendanceEventChoice,
  enqueueOfflineScan,
} from "@/lib/offlineQueue";
import { TOUCH } from "@/components/ui";
import { useAnnounce } from "@/components/feedback";
import { readScanFailure } from "@/lib/scanError";
import { theme } from "@/lib/theme";

type FeedbackState =
  | { kind: "verified"; title: string; detail: string }
  | { kind: "flagged"; title: string; detail: string }
  | { kind: "offline"; title: string; detail: string }
  | { kind: "error"; title: string; detail: string }
  | null;

const EVENTS: { id: AttendanceEventChoice; label: string }[] = [
  { id: "auto", label: "Automático" },
  { id: "pausa_inicio", label: "Iniciar pausa" },
  { id: "pausa_fin", label: "Fin de pausa" },
  { id: "salida", label: "Salida" },
];

export default function FicharScreen() {
  const {
    profile,
    isAdmin,
    pendingOfflineCount,
    setViewAsEmployee,
    refreshOfflineCount,
  } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [desiredEvent, setDesiredEvent] = useState<AttendanceEventChoice>("auto");
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [manualCode, setManualCode] = useState("");
  useAnnounce(processing ? "Registrando fichada" : feedback ? `${feedback.title}. ${feedback.detail}` : null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const processQrCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code || processing) return;

      const now = Date.now();
      if (lastScanRef.current.code === code && now - lastScanRef.current.at < 3500) {
        return;
      }
      lastScanRef.current = { code, at: now };

      setProcessing(true);
      setFeedback(null);
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      }

      const requestId = randomUUID();
      const capturedAt = new Date().toISOString();
      let gps = null;

      // Strictly foreground single-shot GPS read ONLY for static poster QR codes
      if (code.startsWith("nomia-static:") && Platform.OS !== "web") {
        gps = await readForegroundGpsOnce(2500);
      }

      try {
        const { data, error } = await supabase.functions.invoke("validate-qr-scan", {
          body: {
            qr_code: code,
            request_id: requestId,
            desired_event: desiredEvent,
            captured_at: capturedAt,
            gps,
          },
        });

        const payload = data as {
          success?: boolean;
          record_type?: string;
          recorded_at?: string;
          verification_status?: string;
          message?: string;
          code?: string;
          error?: string;
        } | null;

        if (!error && payload?.success) {
          const isFlagged = payload.verification_status === "flagged";
          const label = formatRecordTypeLabel(payload.record_type ?? "entrada");
          const hora = payload.recorded_at ? formatArTime(payload.recorded_at) : formatArTime(capturedAt);
          if (Platform.OS !== "web") {
            Haptics.notificationAsync(
              isFlagged
                ? Haptics.NotificationFeedbackType.Warning
                : Haptics.NotificationFeedbackType.Success,
            ).catch(() => undefined);
          }
          setFeedback({
            kind: isFlagged ? "flagged" : "verified",
            title: isFlagged ? `${label} registrada con alerta` : `${label} confirmada`,
            detail: isFlagged
              ? `${hora} hs · Tu encargado la va a revisar.`
              : `${hora} hs · ${payload.message ?? "Asistencia verificada correctamente."}`,
          });
          setManualCode("");
          return;
        }

        // Solo se guarda para después si no hubo respuesta: un rechazo no es falta de señal.
        const failure = await readScanFailure(data, error);
        if (failure.kind !== "offline") {
          setFeedback({
            kind: "error",
            title: "Tu fichada no se registró",
            detail:
              failure.kind === "rejected"
                ? (failure.message ?? "Verificá que sea el QR vigente de tu sucursal.")
                : `${failure.message ?? "El servidor no pudo registrarla."} Volvé a intentar en un momento.`,
          });
          // Permite reintentar el mismo código enseguida.
          if (failure.kind === "server") lastScanRef.current = { code: "", at: 0 };
          return;
        }

        // Sin conexión -> encrypt & save locally without blocking the employee
        await enqueueOfflineScan({
          qr_code: code,
          desired_event: desiredEvent,
          gps,
          request_id: requestId,
          captured_at: capturedAt,
        });
        await refreshOfflineCount();
        setFeedback({
          kind: "offline",
          title: "Fichada guardada sin conexión",
          detail: `${formatArTime(capturedAt)} hs · Quedó en tu teléfono y se envía sola cuando vuelva la señal.`,
        });
        setManualCode("");
      } catch {
        await enqueueOfflineScan({
          qr_code: code,
          desired_event: desiredEvent,
          gps,
          request_id: requestId,
          captured_at: capturedAt,
        });
        await refreshOfflineCount();
        setFeedback({
          kind: "offline",
          title: "Fichada guardada sin conexión",
          detail: `${formatArTime(capturedAt)} hs · Quedó en tu teléfono y se envía sola cuando vuelva la señal.`,
        });
        setManualCode("");
      } finally {
        setProcessing(false);
      }
    },
    [processing, desiredEvent, refreshOfflineCount],
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View>
            <Text role="heading" style={styles.greeting}>
              Hola, {profile?.full_name?.split(" ")[0] ?? "equipo"}
            </Text>
            <Text style={styles.subtitle}>Escaneá el QR de tu sucursal</Text>
          </View>
          {isAdmin ? (
            <Pressable accessibilityRole="button" style={styles.switchBtn} onPress={() => setViewAsEmployee(false)}>
              <Ionicons aria-hidden name="shield-outline" size={16} color={theme.primary} />
              <Text style={styles.switchBtnText}>Dueño</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.chipsRow} role="radiogroup" aria-label="Tipo de fichada">
          {EVENTS.map((ev) => {
            const active = desiredEvent === ev.id;
            return (
              <Pressable
                role="radio"
                aria-checked={active}
                key={ev.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setDesiredEvent(ev.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{ev.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.scannerBox}>
          {Platform.OS === "web" ? (
            <View style={styles.permissionBox}>
              <Ionicons aria-hidden name="qr-code-outline" size={48} color={theme.primary} />
              <Text style={styles.permissionTitle}>Cámara nativa en iOS / Android</Text>
              <Text style={styles.permissionText}>
                En la vista web podés probar el fichaje pegando un código QR abajo.
              </Text>
            </View>
          ) : !permission ? (
            <ActivityIndicator color={theme.primary} aria-label="Cargando la cámara" />
          ) : !permission.granted ? (
            <View style={styles.permissionBox}>
              <Ionicons aria-hidden name="camera-outline" size={48} color={theme.primary} />
              <Text style={styles.permissionTitle}>Activá la cámara</Text>
              <Text style={styles.permissionText}>
                Solo la usamos para leer el código QR de asistencia. Nunca grabamos audio.
              </Text>
              <Pressable accessibilityRole="button" style={styles.permBtn} onPress={requestPermission}>
                <Text style={styles.permBtnText}>Permitir cámara</Text>
              </Pressable>
            </View>
          ) : (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={
                processing ? undefined : (result) => processQrCode(result.data)
              }
            />
          )}

          {processing ? (
            <View style={styles.processingOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={styles.processingText}>Registrando fichada...</Text>
            </View>
          ) : null}
        </View>

        <View aria-live="assertive" style={feedback ? null : styles.detached}>
          {feedback ? (
            <View
              style={[
                styles.feedbackCard,
                feedback.kind === "verified" && { backgroundColor: theme.successSoft, borderColor: theme.success },
                feedback.kind === "flagged" && { backgroundColor: theme.warningSoft, borderColor: theme.warning },
                feedback.kind === "offline" && { backgroundColor: theme.warningSoft, borderColor: theme.warning },
                feedback.kind === "error" && { backgroundColor: theme.dangerSoft, borderColor: theme.danger },
              ]}
            >
              <Ionicons aria-hidden
                name={
                  feedback.kind === "verified"
                    ? "checkmark-circle"
                    : feedback.kind === "error"
                      ? "close-circle"
                      : "alert-circle"
                }
                size={40}
                color={
                  feedback.kind === "verified"
                    ? theme.success
                    : feedback.kind === "error"
                      ? theme.danger
                      : theme.warning
                }
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.feedbackTitle}>{feedback.title}</Text>
                <Text style={styles.feedbackDetail}>{feedback.detail}</Text>
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.privacyNote}>
          <Ionicons aria-hidden name="shield-checkmark-outline" size={16} color={theme.success} />
          <Text style={styles.privacyText}>
            Usamos tu ubicación solo un momento, al escanear el cartel QR. No te seguimos ni usamos el micrófono.
          </Text>
        </View>

        <View style={styles.manualCard}>
          <Text style={styles.manualLabel}>¿No funciona la cámara? Escribí el código</Text>
          <View style={styles.manualRow}>
            <TextInput
              style={styles.manualInput}
              placeholder="Código del QR"
              placeholderTextColor={theme.muted}
              aria-label="Código del QR"
              value={manualCode}
              onChangeText={setManualCode}
              autoCapitalize="none"
            />
            <Pressable accessibilityRole="button"
              style={[styles.manualBtn, (processing || !manualCode.trim()) && { opacity: 0.6 }]}
              aria-disabled={processing || !manualCode.trim()}
              onPress={() => processQrCode(manualCode)}
              disabled={processing || !manualCode.trim()}
            >
              <Text style={styles.manualBtnText}>Fichar</Text>
            </Pressable>
          </View>
          {pendingOfflineCount > 0 ? (
            <Text style={styles.offlineHint}>
              Tenés {pendingOfflineCount} fichada(s) sin enviar, esperando señal.
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  scroll: { padding: 18, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  greeting: { color: theme.text, fontSize: 22, fontWeight: "800" },
  subtitle: { color: theme.muted, fontSize: 13, marginTop: 2 },
  switchBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  switchBtnText: { color: theme.primary, fontWeight: "700", fontSize: 12 },
  chipsRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { color: theme.muted, fontWeight: "600", fontSize: 13 },
  chipTextActive: { color: theme.onPrimary, fontWeight: "700" },
  scannerBox: {
    height: 310,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionBox: { padding: 24, alignItems: "center", gap: 10 },
  permissionTitle: { color: theme.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  permissionText: { color: theme.muted, fontSize: 13, textAlign: "center", lineHeight: 18 },
  permBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    marginTop: 6,
    backgroundColor: theme.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  permBtnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
  processingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  processingText: { color: theme.text, fontWeight: "600", fontSize: 15 },
  feedbackCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  feedbackTitle: { color: theme.text, fontWeight: "800", fontSize: 22 },
  feedbackDetail: { color: theme.text, fontSize: 16, marginTop: 4 },
  detached: { position: "absolute" },
  privacyNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.card,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  privacyText: { color: theme.muted, fontSize: 12, flex: 1 },
  manualCard: {
    backgroundColor: theme.card,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 8,
  },
  manualLabel: { color: theme.muted, fontSize: 12, fontWeight: "600" },
  manualRow: { flexDirection: "row", gap: 8 },
  manualInput: {
    minHeight: TOUCH,
    flex: 1,
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  manualBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
  },
  manualBtnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 13 },
  offlineHint: { color: theme.warning, fontSize: 12, fontWeight: "600" },
});
