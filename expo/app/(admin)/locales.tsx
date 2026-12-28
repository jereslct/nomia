import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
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
import { readForegroundGpsOnce } from "@/lib/foregroundGps";
import { formatArDateTime } from "@/lib/laborSummary";
import { SectionTabs, TOUCH } from "@/components/ui";
import { auditLabel } from "@/lib/labels";
import { theme } from "@/lib/theme";

type Section = "sucursales" | "turnos" | "auditoria" | "cuenta";

type LocRow = {
  id: string;
  name: string;
  address: string | null;
  verification_mode?: string | null;
  geofence_radius_meters?: number | null;
  latitude?: number | null;
  longitude?: number | null;
};

type ShiftRow = {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
};

type AuditRow = {
  id: string;
  action?: string;
  event?: string;
  reason?: string;
  created_at: string;
};

// Apple Guideline 3.1.3(c): ZERO pricing, ZERO plan tiers, ZERO Mercado Pago links anywhere here.
export default function LocalesScreen() {
  const { user, organizationId, signOut } = useAuth();
  const [section, setSection] = useState<Section>("sucursales");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [locs, setLocs] = useState<LocRow[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);

  const [newLocName, setNewLocName] = useState("");
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioOn, setBioOn] = useState(false);

  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const [lRes, sRes, aRes] = await Promise.all([
        supabase
          .from("locations")
          .select("id, name, address, verification_mode, geofence_radius_meters, latitude, longitude")
          .eq("organization_id", organizationId)
          .order("name"),
        supabase
          .from("work_shifts")
          .select("id, name, start_time, end_time")
          .eq("organization_id", organizationId)
          .order("name"),
        supabase
          .from("attendance_corrections")
          .select("id, action, reason, created_at")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .limit(40),
      ]);

      setLocs((lRes.data as LocRow[] | null) ?? []);
      setShifts((sRes.data as ShiftRow[] | null) ?? []);
      setAudits((aRes.data as AuditRow[] | null) ?? []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadAll();
    Promise.all([getBiometricSupport(), isBiometricEnabled()]).then(([sup, on]) => {
      setBioAvailable(sup.available);
      setBioOn(on);
    });
  }, [loadAll]);

  const createBranch = async () => {
    if (!user || !organizationId || !newLocName.trim()) return;
    const { error } = await supabase.from("locations").insert({
      organization_id: organizationId,
      name: newLocName.trim(),
      created_by: user.id,
      is_active: true,
    });
    if (error) Alert.alert("Error", error.message);
    else {
      setNewLocName("");
      loadAll();
    }
  };

  const toggleMode = async (loc: LocRow) => {
    const nextMode =
      loc.verification_mode === "static_qr_gps_selfie"
        ? "dynamic_qr"
        : "static_qr_gps_selfie";
    const { error } = await supabase
      .from("locations")
      .update({ verification_mode: nextMode })
      .eq("id", loc.id);
    if (error) Alert.alert("Error", error.message);
    else loadAll();
  };

  const saveBranchGps = async (loc: LocRow) => {
    const fix = await readForegroundGpsOnce(5000);
    if (!fix) {
      Alert.alert("Sin GPS", "Activá la ubicación del teléfono para guardar dónde está este local.");
      return;
    }
    const { error } = await supabase
      .from("locations")
      .update({ latitude: fix.lat, longitude: fix.lng })
      .eq("id", loc.id);
    if (error) Alert.alert("Error", error.message);
    else {
      Alert.alert("Ubicación fijada", "Guardamos la ubicación de este local.");
      loadAll();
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
        Alert.alert("No se pudo eliminar", payload?.error ?? error?.message ?? "Intentá de nuevo.");
        return;
      }
      setDeleteModal(false);
      await signOut();
    } finally {
      setDeleting(false);
    }
  };

  const tabs: { id: Section; label: string }[] = [
    { id: "sucursales", label: "Sucursales" },
    { id: "turnos", label: "Turnos" },
    { id: "auditoria", label: "Auditoría" },
    { id: "cuenta", label: "Mi Cuenta" },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll();
            }}
            tintColor={theme.primary}
          />
        }
      >
        <Text role="heading" style={styles.title}>Locales y Ajustes</Text>

        <SectionTabs label="Secciones de locales" tabs={tabs} value={section} onChange={setSection} />

        {loading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
        ) : section === "sucursales" ? (
          <View style={styles.list}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Nueva sucursal</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. Local Palermo"
                placeholderTextColor={theme.muted}
                aria-label="Nombre de la sucursal"
                value={newLocName}
                onChangeText={setNewLocName}
              />
              <Pressable accessibilityRole="button" style={styles.btn} onPress={createBranch}>
                <Text style={styles.btnText}>Agregar sucursal</Text>
              </Pressable>
            </View>

            {locs.map((loc) => (
              <View key={loc.id} style={styles.card}>
                <Text style={styles.cardTitle}>{loc.name}</Text>
                <Text style={styles.cardMeta}>
                  Modo:{" "}
                  {loc.verification_mode === "static_qr_gps_selfie"
                    ? "Cartel QR + GPS + Selfie"
                    : "QR Dinámico Rotativo"}
                </Text>
                <View style={styles.actionRow}>
                  <Pressable accessibilityRole="button" style={styles.smallBtn} aria-label={`Cambiar modo de ${loc.name}`} onPress={() => toggleMode(loc)}>
                    <Text style={styles.smallBtnText}>Cambiar modo</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={styles.smallBtn} aria-label={`Fijar GPS aquí para ${loc.name}`} onPress={() => saveBranchGps(loc)}>
                    <Text style={styles.smallBtnText}>Fijar GPS aquí</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : section === "turnos" ? (
          <View style={styles.list}>
            {shifts.length === 0 ? (
              <Text style={styles.empty}>No hay turnos configurados aún.</Text>
            ) : (
              shifts.map((s) => (
                <View key={s.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{s.name}</Text>
                  <Text style={styles.cardMeta}>
                    {s.start_time.slice(0, 5)} a {s.end_time.slice(0, 5)} hs
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : section === "auditoria" ? (
          <View style={styles.list}>
            {audits.length === 0 ? (
              <Text style={styles.empty}>Sin correcciones ni alertas registradas.</Text>
            ) : (
              audits.map((a) => (
                <View key={a.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{auditLabel(a.action ?? a.event ?? "Evento")}</Text>
                  <Text style={styles.cardMeta}>
                    {formatArDateTime(a.created_at)} hs · {a.reason ?? ""}
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={styles.list}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{user?.email ?? ""}</Text>
              <View style={styles.switchRow}>
                <Text style={styles.cardMeta}>Bloqueo biométrico rápido</Text>
                <Switch
                  aria-label="Bloqueo biométrico rápido"
                  value={bioOn}
                  onValueChange={async (v) => {
                    setBioOn(v);
                    await setBiometricEnabled(v);
                  }}
                  disabled={!bioAvailable}
                  trackColor={{ false: theme.inputBorder, true: theme.primary }}
              thumbColor={theme.card}
              // react-native-web pinta el pulgar verde azulado si no se indica.
              {...({ activeThumbColor: theme.card } as object)}
                />
              </View>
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
          </View>
        )}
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
            <Text style={styles.cardMeta}>
              Si tenés empleados activos, primero desvinculalos desde Equipo. Escribí ELIMINAR para confirmar.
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
            <View style={styles.actionRow}>
              <Pressable accessibilityRole="button" style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => setDeleteModal(false)}>
                <Text style={styles.secondaryBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable accessibilityRole="button"
                style={[styles.confirmDeleteBtn, { flex: 1 }]}
                onPress={handleDeleteAccount}
                disabled={deleting || deleteWord.trim().toUpperCase() !== "ELIMINAR"}
              >
                <Text style={styles.confirmDeleteText}>{deleting ? "Eliminando..." : "Eliminar"}</Text>
              </Pressable>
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
  title: { color: theme.text, fontSize: 23, fontWeight: "800" },
  list: { gap: 10 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  cardTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  cardMeta: { color: theme.muted, fontSize: 13, lineHeight: 18 },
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
  btn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
  actionRow: { flexDirection: "row", gap: 8 },
  smallBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallBtnText: { color: theme.primary, fontWeight: "700", fontSize: 12 },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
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
  empty: { color: theme.muted, fontSize: 14, paddingVertical: 14 },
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
