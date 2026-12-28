import React, { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import {
  getBiometricSupport,
  isBiometricEnabled,
  setBiometricEnabled,
} from "@/lib/biometrics";
import { TOUCH } from "@/components/ui";
import { ActionButton, functionErrorMessage, Notice, type NoticeMessage } from "@/components/feedback";
import { theme } from "@/lib/theme";

export default function PerfilScreen() {
  const { user, profile, organizationId, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone_number ?? "");
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioLabel, setBioLabel] = useState("Biometría");
  const [bioOn, setBioOn] = useState(false);
  const [consentSaved, setConsentSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<NoticeMessage>(null);
  const [consentNotice, setConsentNotice] = useState<NoticeMessage>(null);

  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setPhone(profile?.phone_number ?? "");
  }, [profile]);

  useEffect(() => {
    Promise.all([getBiometricSupport(), isBiometricEnabled()]).then(([sup, on]) => {
      setBioAvailable(sup.available);
      setBioLabel(sup.label);
      setBioOn(on);
    });
  }, []);

  const saveProfile = async () => {
    if (!user) return;
    setProfileNotice(null);
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: fullName.trim(), phone_number: phone.trim() || null })
        .eq("user_id", user.id);
      if (error) {
        setProfileNotice({ tone: "error", text: `No se pudo guardar. ${error.message}` });
      } else {
        await refreshProfile();
        setProfileNotice({ tone: "success", text: "Guardamos tus datos." });
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleBiometric = async (next: boolean) => {
    setBioOn(next);
    await setBiometricEnabled(next);
  };

  const acceptPrivacyConsent = async () => {
    if (!user || !organizationId) return;
    const { error } = await supabase.from("privacy_consents").insert({
      user_id: user.id,
      organization_id: organizationId,
      policy_version: "2026-12-v1",
    });
    if (!error || error.code === "23505") {
      setConsentSaved(true);
      setConsentNotice({ tone: "success", text: "Gracias. Quedó constancia según la Ley 25.326." });
    } else {
      setConsentNotice({ tone: "error", text: "No pudimos registrarlo. Revisá tu conexión e intentá de nuevo." });
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteWord.trim().toUpperCase() !== "ELIMINAR") return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-own-account", {
        body: { confirmation: "ELIMINAR" },
      });
      const payload = data as { success?: boolean; error?: string } | null;
      if (error || !payload?.success) {
        Alert.alert("No se pudo eliminar", await functionErrorMessage(data, error));
        return;
      }
      setDeleteModal(false);
      await signOut();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text role="heading" style={styles.title}>Mi Perfil</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Correo</Text>
          <Text style={styles.readonly}>{user?.email ?? ""}</Text>

          <Text style={styles.label}>Nombre completo</Text>
          <TextInput
            style={styles.input}
            aria-label="Nombre completo"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Tu nombre"
            placeholderTextColor={theme.muted}
          />

          <Text style={styles.label}>Teléfono</Text>
          <TextInput
            style={styles.input}
            aria-label="Teléfono"
            value={phone}
            onChangeText={setPhone}
            placeholder="+54 9 11 ..."
            placeholderTextColor={theme.muted}
            keyboardType="phone-pad"
          />

          <ActionButton
            style={styles.primaryBtn}
            onPress={saveProfile}
            disabled={saving}
            label="Guardar cambios"
            textStyle={styles.primaryBtnText}
          />
          <Notice notice={profileNotice} />
        </View>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Bloqueo con {bioLabel}</Text>
              <Text style={styles.muted}>
                {bioAvailable
                  ? "Abrí Nomia en menos de 3 segundos sin escribir tu clave."
                  : "No hay biometría configurada en este dispositivo."}
              </Text>
            </View>
            <Switch
              aria-label={`Bloqueo con ${bioLabel}`}
              value={bioOn}
              onValueChange={toggleBiometric}
              disabled={!bioAvailable}
              trackColor={{ false: theme.inputBorder, true: theme.primary }}
              thumbColor={theme.card}
              // react-native-web pinta el pulgar verde azulado si no se indica.
              {...({ activeThumbColor: theme.card } as object)}
            />
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.iconHeading}>
            <Ionicons aria-hidden name="shield-checkmark" size={20} color={theme.success} />
            <Text style={styles.cardTitle}>Tu privacidad (Ley 25.326)</Text>
          </View>
          <Text style={styles.muted}>
            • Ubicación GPS: solo 1 segundo al escanear un Cartel QR. Nunca en segundo plano.
          </Text>
          <Text style={styles.muted}>• Micrófono: desactivado en todo momento.</Text>
          <Text style={styles.muted}>
            • Acceso a tus datos: podés consultar todas tus horas, recibos y comprobantes desde la app.
          </Text>
          <Pressable accessibilityRole="button"
            style={[styles.secondaryBtn, consentSaved && { borderColor: theme.success, borderWidth: 1 }]}
            onPress={acceptPrivacyConsent}
          >
            <Text style={styles.secondaryBtnText}>
              {consentSaved ? "Consentimiento registrado" : "Confirmar lectura de privacidad"}
            </Text>
          </Pressable>
          <Notice notice={consentNotice} />
        </View>

        <Pressable accessibilityRole="button" style={styles.secondaryBtn} onPress={() => signOut()}>
          <Text style={styles.secondaryBtnText}>Cerrar sesión</Text>
        </Pressable>

        <Pressable accessibilityRole="button"
          style={styles.dangerBtn}
          onPress={() => {
            setDeleteWord("");
            setDeleteModal(true);
          }}
        >
          <Ionicons aria-hidden name="trash-outline" size={18} color={theme.danger} />
          <Text style={styles.dangerBtnText}>Eliminar mi cuenta</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={deleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard} role="dialog" aria-modal aria-label="Eliminar cuenta">
            <Text role="heading" style={styles.modalTitle}>Eliminar cuenta</Text>
            <Text style={styles.muted}>
              Esta acción elimina tu cuenta de forma permanente y no se puede deshacer. Escribí ELIMINAR para confirmar.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="ELIMINAR"
              placeholderTextColor={theme.muted}
              aria-label="Escribí ELIMINAR para confirmar"
              value={deleteWord}
              onChangeText={setDeleteWord}
              autoCapitalize="characters"
            />
            <View style={styles.modalActions}>
              <Pressable accessibilityRole="button" style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => setDeleteModal(false)}>
                <Text style={styles.secondaryBtnText}>Cancelar</Text>
              </Pressable>
              <ActionButton
                style={[styles.confirmDeleteBtn, { flex: 1 }]}
                onPress={handleDeleteAccount}
                disabled={deleting || deleteWord.trim().toUpperCase() !== "ELIMINAR"}
                label="Eliminar"
                textStyle={styles.confirmDeleteText}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  scroll: { padding: 18, gap: 14 },
  title: { color: theme.text, fontSize: 24, fontWeight: "800" },
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    gap: 8,
  },
  cardTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  iconHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { color: theme.muted, fontSize: 12, fontWeight: "600", marginTop: 4 },
  readonly: { color: theme.text, fontSize: 14, opacity: 0.8 },
  muted: { color: theme.muted, fontSize: 13, lineHeight: 18 },
  input: {
    minHeight: TOUCH,
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  primaryBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 6,
  },
  primaryBtnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 15 },
  secondaryBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.surface,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryBtnText: { color: theme.text, fontWeight: "600", fontSize: 14 },
  dangerBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.dangerSoft,
    borderColor: theme.danger,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
  },
  dangerBtnText: { color: theme.danger, fontWeight: "700", fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: theme.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: theme.danger, fontSize: 18, fontWeight: "800" },
  modalActions: { flexDirection: "row", gap: 10 },
  confirmDeleteBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.dangerSolid,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  confirmDeleteText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
});
