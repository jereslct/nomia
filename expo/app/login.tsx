import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/authContext";
import { TOUCH } from "@/components/ui";
import { Field, useAnnounce } from "@/components/feedback";
import { theme } from "@/lib/theme";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  useAnnounce(error);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setFieldErrors({
        email: email.trim() ? undefined : "Escribí tu correo.",
        password: password ? undefined : "Escribí tu contraseña.",
      });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await signIn(email, password);
      if (res.error) {
        setError(
          res.error === "Invalid login credentials"
            ? "El correo o la contraseña no son correctos."
            : res.error,
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.wrap}
      >
        <View style={styles.brandBox}>
          <View style={styles.logoBadge}>
            <Ionicons aria-hidden name="qr-code-outline" size={32} color={theme.onPrimary} />
          </View>
          <Text role="heading" style={styles.brand}>Nomia</Text>
          <Text style={styles.subtitle}>
            Asistencia y recibos de tu equipo en un solo lugar
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Correo electrónico</Text>
          <Field
            style={styles.input}
            placeholder="nombre@empresa.com"
            aria-label="Correo electrónico"
            value={email}
            onChangeText={setEmail}
            error={fieldErrors.email}
            onSubmitEditing={handleLogin}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />

          <Text style={[styles.label, { marginTop: 14 }]}>Contraseña</Text>
          <Field
            style={styles.input}
            placeholder="Tu contraseña"
            aria-label="Contraseña"
            value={password}
            onChangeText={setPassword}
            error={fieldErrors.password}
            onSubmitEditing={handleLogin}
            secureTextEntry
            autoComplete="current-password"
          />

          {error ? (
            <View style={styles.errorBox} role="alert">
              <Ionicons aria-hidden name="alert-circle-outline" size={16} color={theme.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable accessibilityRole="button"
            style={[styles.button, submitting && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={theme.onPrimary} aria-label="Ingresando" />
            ) : (
              <Text style={styles.buttonText}>Ingresar</Text>
            )}
          </Pressable>

          <Text style={styles.helper}>
            Usá las credenciales asignadas por tu empresa. Solo pedimos ubicación puntual si escaneás un cartel QR.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  wrap: { flex: 1, justifyContent: "center", padding: 24, gap: 24 },
  brandBox: { alignItems: "center", gap: 8 },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { color: theme.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { color: theme.muted, fontSize: 14, textAlign: "center", maxWidth: 280 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 20,
  },
  label: { color: theme.text, fontSize: 13, fontWeight: "600", marginBottom: 6 },
  input: {
    minHeight: TOUCH,
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    backgroundColor: theme.dangerSoft,
    padding: 10,
    borderRadius: 10,
  },
  errorText: { color: theme.danger, fontSize: 13, flex: 1 },
  button: {
    minHeight: TOUCH,
    justifyContent: "center",
    marginTop: 18,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: theme.onPrimary, fontSize: 16, fontWeight: "700" },
  helper: { color: theme.muted, fontSize: 12, textAlign: "center", marginTop: 14, lineHeight: 17 },
});
