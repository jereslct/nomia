import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TOUCH } from "@/components/ui";
import { theme } from "@/lib/theme";

/** VoiceOver no lee las regiones "aria-live": en iOS hay que pedir el anuncio a mano. */
export function useAnnounce(message: string | null | undefined) {
  useEffect(() => {
    if (message && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}

export type NoticeMessage = { tone: "success" | "error"; text: string } | null;

/** Resultado de una acción, junto a donde se hizo. La región queda montada para que se anuncie. */
export function Notice({ notice }: { notice: NoticeMessage }) {
  useAnnounce(notice?.text);
  const error = notice?.tone === "error";
  return (
    <View aria-live="polite" style={notice ? null : styles.detached}>
      {notice ? (
        <View style={[styles.notice, { backgroundColor: error ? theme.dangerSoft : theme.successSoft }]}>
          <Ionicons
            aria-hidden
            name={error ? "alert-circle" : "checkmark-circle"}
            size={18}
            color={error ? theme.danger : theme.success}
          />
          <Text style={[styles.noticeText, { color: error ? theme.danger : theme.success }]}>
            {notice.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Campo con su mensaje de error debajo. */
export function Field({ error, style, ...props }: TextInputProps & { error?: string | null }) {
  useAnnounce(error);
  const label = props["aria-label"];
  return (
    <View>
      <TextInput
        placeholderTextColor={theme.muted}
        {...props}
        aria-label={error ? `${label}. Error: ${error}` : label}
        {...({ "aria-invalid": Boolean(error) } as object)}
        style={[style, error ? styles.invalid : null]}
      />
      <View aria-live="polite">{error ? <Text style={styles.fieldError}>{error}</Text> : null}</View>
    </View>
  );
}

/** Botón que muestra un giro y no se deja repetir mientras guarda. */
export function ActionButton({
  label,
  onPress,
  style,
  textStyle,
  icon,
  disabled,
  ...rest
}: Omit<PressableProps, "onPress" | "style" | "children"> & {
  label: string;
  onPress: () => unknown;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const press = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await onPress();
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const color = StyleSheet.flatten(textStyle)?.color ?? theme.primary;

  return (
    <Pressable
      role="button"
      {...rest}
      aria-busy={busy}
      aria-disabled={Boolean(disabled) || busy}
      disabled={Boolean(disabled) || busy}
      onPress={press}
      style={[style, disabled || busy ? styles.disabled : null]}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : icon}
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

/** Esqueleto de lista mientras carga. */
export function LoadingList({ rows = 3 }: { rows?: number }) {
  return (
    <View style={styles.list} role="progressbar" aria-label="Cargando" accessible>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.skeleton}>
          <View style={[styles.bar, { width: "55%" }]} />
          <View style={[styles.bar, { width: "35%" }]} />
        </View>
      ))}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const message = "No pudimos cargar esta información. Revisá tu conexión.";
  useAnnounce(message);
  return (
    <View style={styles.state} role="alert">
      <Ionicons aria-hidden name="cloud-offline-outline" size={32} color={theme.danger} />
      <Text style={styles.stateText}>{message}</Text>
      <Pressable role="button" style={styles.retry} onPress={onRetry}>
        <Text style={styles.retryText}>Reintentar</Text>
      </Pressable>
    </View>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <Ionicons aria-hidden name="file-tray-outline" size={28} color={theme.muted} />
      <Text style={styles.stateText}>{text}</Text>
    </View>
  );
}

/** Mensaje de error de una función de Supabase: con un estado no 2xx viene dentro de `error.context`. */
export async function functionErrorMessage(data: unknown, error: unknown): Promise<string> {
  const fromData = (data as { error?: string } | null)?.error;
  if (fromData) return fromData;
  try {
    const response = (error as { context?: Response } | null)?.context;
    const body = (await response?.clone().json()) as { error?: string } | undefined;
    if (body?.error) return body.error;
  } catch {
    // Sin cuerpo legible: se usa el texto genérico.
  }
  return "Revisá tu conexión e intentá de nuevo.";
}

const styles = StyleSheet.create({
  detached: { position: "absolute" },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10 },
  noticeText: { flex: 1, fontSize: 13, fontWeight: "600" },
  invalid: { borderColor: theme.danger, borderWidth: 2 },
  fieldError: { color: theme.danger, fontSize: 13, marginTop: 4 },
  disabled: { opacity: 0.6 },
  list: { gap: 10 },
  skeleton: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  bar: { height: 12, borderRadius: 6, backgroundColor: theme.border },
  state: { alignItems: "center", gap: 8, paddingVertical: 24, paddingHorizontal: 16 },
  stateText: { color: theme.muted, fontSize: 14, textAlign: "center" },
  retry: {
    minHeight: TOUCH,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: theme.primary,
  },
  retryText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
});
