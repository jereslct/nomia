import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import { SectionTabs, TOUCH } from "@/components/ui";
import { absenceTypeLabel, formatDate, statusLabel } from "@/lib/labels";
import { theme } from "@/lib/theme";

type Section = "equipo" | "vacaciones" | "faltas" | "docs";

type MemberRow = {
  user_id: string;
  full_name: string;
  email: string;
  dni: string;
  kiosk_pin: string;
};

type VacationRow = {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  days_count: number;
  status: string;
};

type AbsenceRow = {
  id: string;
  user_id: string;
  date: string;
  type: string;
  status: string;
  justification: string | null;
};

type DocRow = {
  id: string;
  user_id: string;
  title: string;
  status: string;
};

export default function EquipoScreen() {
  const { user, organizationId } = useAuth();
  const [section, setSection] = useState<Section>("equipo");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [vacations, setVacations] = useState<VacationRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [docs, setDocs] = useState<DocRow[]>([]);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const [mRes, aRes, vRes, abRes, dRes] = await Promise.all([
        supabase
          .from("organization_members")
          .select("user_id")
          .eq("organization_id", organizationId)
          .eq("status", "accepted"),
        supabase
          .from("employee_assignments")
          .select("user_id, dni, kiosk_pin")
          .eq("organization_id", organizationId),
        supabase
          .from("vacation_requests")
          .select("id, user_id, start_date, end_date, days_count, status")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("absences")
          .select("id, user_id, date, type, status, justification")
          .eq("organization_id", organizationId)
          .order("date", { ascending: false })
          .limit(50),
        supabase
          .from("employee_documents")
          .select("id, user_id, title, status")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      const userIds = ((mRes.data as { user_id: string }[] | null) ?? []).map((m) => m.user_id);
      const profMap: Record<string, { full_name: string; email: string }> = {};
      const nameMap: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, full_name, email")
          .in("user_id", userIds);
        for (const p of (profs as { user_id: string; full_name: string; email: string }[] | null) ?? []) {
          profMap[p.user_id] = p;
          nameMap[p.user_id] = p.full_name;
        }
      }

      const assignMap = new Map<string, { dni?: string | null; kiosk_pin?: string | null }>();
      for (const a of (aRes.data as { user_id: string; dni?: string | null; kiosk_pin?: string | null }[] | null) ?? []) {
        assignMap.set(a.user_id, a);
      }

      setMembers(
        userIds.map((uid) => ({
          user_id: uid,
          full_name: profMap[uid]?.full_name ?? "Sin nombre",
          email: profMap[uid]?.email ?? "",
          dni: assignMap.get(uid)?.dni ?? "",
          kiosk_pin: assignMap.get(uid)?.kiosk_pin ?? "",
        })),
      );
      setNames(nameMap);
      setVacations((vRes.data as VacationRow[] | null) ?? []);
      setAbsences((abRes.data as AbsenceRow[] | null) ?? []);
      setDocs((dRes.data as DocRow[] | null) ?? []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const createEmployee = async () => {
    if (!organizationId || !newName.trim() || !newEmail.trim() || newPass.length < 8) {
      Alert.alert("Datos incompletos", "Completá nombre, email y contraseña (mínimo 8 caracteres).");
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-employee", {
        body: {
          email: newEmail.trim(),
          password: newPass,
          full_name: newName.trim(),
          organization_id: organizationId,
        },
      });
      const payload = data as { error?: string; user?: unknown } | null;
      if (error || payload?.error) {
        Alert.alert("No se pudo crear", payload?.error ?? error?.message ?? "Intentá de nuevo.");
        return;
      }
      setNewName("");
      setNewEmail("");
      setNewPass("");
      Alert.alert("Empleado creado", "Ya puede ingresar con su correo y contraseña.");
      loadAll();
    } finally {
      setCreating(false);
    }
  };

  const reviewVacation = async (id: string, status: "approved" | "rejected") => {
    if (!user) return;
    const { error } = await supabase
      .from("vacation_requests")
      .update({
        status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) Alert.alert("Error", error.message);
    else loadAll();
  };

  const reviewAbsence = async (id: string, status: "approved" | "rejected") => {
    if (!user) return;
    const { error } = await supabase
      .from("absences")
      .update({
        status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) Alert.alert("Error", error.message);
    else loadAll();
  };

  const reviewDoc = async (id: string, status: "approved" | "rejected") => {
    if (!user) return;
    const { error } = await supabase
      .from("employee_documents")
      .update({
        status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) Alert.alert("Error", error.message);
    else loadAll();
  };

  const tabs: { id: Section; label: string }[] = [
    { id: "equipo", label: "Equipo" },
    { id: "vacaciones", label: "Vacaciones" },
    { id: "faltas", label: "Faltas" },
    { id: "docs", label: "Documentos" },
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
        <Text role="heading" style={styles.title}>Equipo y RRHH</Text>

        <SectionTabs label="Secciones de equipo" tabs={tabs} value={section} onChange={setSection} />

        {loading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
        ) : section === "equipo" ? (
          <View style={styles.list}>
            <View style={styles.formCard}>
              <Text role="heading" style={styles.formTitle}>Alta rápida de empleado</Text>
              <TextInput
                style={styles.input}
                placeholder="Nombre completo"
                placeholderTextColor={theme.muted}
                aria-label="Nombre completo"
                value={newName}
                onChangeText={setNewName}
              />
              <TextInput
                style={styles.input}
                placeholder="Correo electrónico"
                placeholderTextColor={theme.muted}
                aria-label="Correo electrónico del empleado"
                value={newEmail}
                onChangeText={setNewEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <TextInput
                style={styles.input}
                placeholder="Contraseña inicial (mín. 8)"
                placeholderTextColor={theme.muted}
                aria-label="Contraseña inicial, mínimo 8 caracteres"
                value={newPass}
                onChangeText={setNewPass}
                secureTextEntry
              />
              <Pressable accessibilityRole="button" style={styles.btn} onPress={createEmployee} disabled={creating}>
                <Text style={styles.btnText}>{creating ? "Creando..." : "Crear empleado"}</Text>
              </Pressable>
            </View>

            {members.map((m) => (
              <View key={m.user_id} style={styles.card}>
                <Text style={styles.cardTitle}>{m.full_name}</Text>
                <Text style={styles.cardMeta}>{m.email}</Text>
                {m.dni ? (
                  <Text style={styles.cardMeta}>
                    DNI: {m.dni} {m.kiosk_pin ? "· PIN kiosco activo" : ""}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : section === "vacaciones" ? (
          <View style={styles.list}>
            {vacations.map((v) => (
              <View key={v.id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {names[v.user_id] ?? "Empleado"} · {v.days_count} día(s)
                </Text>
                <Text style={styles.cardMeta}>
                  {formatDate(v.start_date)} al {formatDate(v.end_date)} · {statusLabel(v.status)}
                </Text>
                {v.status === "pending" ? (
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.successSoft }]}
                      aria-label={`Aprobar vacaciones de ${names[v.user_id] ?? "Empleado"}`}
                      onPress={() => reviewVacation(v.id, "approved")}
                    >
                      <Text style={{ color: theme.success, fontWeight: "700", fontSize: 12 }}>
                        Aprobar
                      </Text>
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.dangerSoft }]}
                      aria-label={`Rechazar vacaciones de ${names[v.user_id] ?? "Empleado"}`}
                      onPress={() => reviewVacation(v.id, "rejected")}
                    >
                      <Text style={{ color: theme.danger, fontWeight: "700", fontSize: 12 }}>
                        Rechazar
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : section === "faltas" ? (
          <View style={styles.list}>
            {absences.map((a) => (
              <View key={a.id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {names[a.user_id] ?? "Empleado"} · {formatDate(a.date)}
                </Text>
                <Text style={styles.cardMeta}>
                  {absenceTypeLabel(a.type)} · {statusLabel(a.status)} {a.justification ? `· ${a.justification}` : ""}
                </Text>
                {a.status === "pending" ? (
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.successSoft }]}
                      aria-label={`Justificar la falta de ${names[a.user_id] ?? "Empleado"}`}
                      onPress={() => reviewAbsence(a.id, "approved")}
                    >
                      <Text style={{ color: theme.success, fontWeight: "700", fontSize: 12 }}>
                        Justificar
                      </Text>
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.dangerSoft }]}
                      aria-label={`Rechazar la falta de ${names[a.user_id] ?? "Empleado"}`}
                      onPress={() => reviewAbsence(a.id, "rejected")}
                    >
                      <Text style={{ color: theme.danger, fontWeight: "700", fontSize: 12 }}>
                        Rechazar
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.list}>
            {docs.map((d) => (
              <View key={d.id} style={styles.card}>
                <Text style={styles.cardTitle}>{d.title}</Text>
                <Text style={styles.cardMeta}>
                  {names[d.user_id] ?? "Empleado"} · {statusLabel(d.status)}
                </Text>
                {d.status === "pending" ? (
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.successSoft }]}
                      aria-label={`Aprobar ${d.title} de ${names[d.user_id] ?? "Empleado"}`}
                      onPress={() => reviewDoc(d.id, "approved")}
                    >
                      <Text style={{ color: theme.success, fontWeight: "700", fontSize: 12 }}>
                        Aprobar
                      </Text>
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      style={[styles.actionBtn, { backgroundColor: theme.dangerSoft }]}
                      aria-label={`Rechazar ${d.title} de ${names[d.user_id] ?? "Empleado"}`}
                      onPress={() => reviewDoc(d.id, "rejected")}
                    >
                      <Text style={{ color: theme.danger, fontWeight: "700", fontSize: 12 }}>
                        Rechazar
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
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
    gap: 5,
  },
  cardTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
  cardMeta: { color: theme.muted, fontSize: 12 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  actionBtn: { minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
  formCard: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  formTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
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
    marginTop: 4,
  },
  btnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
});
