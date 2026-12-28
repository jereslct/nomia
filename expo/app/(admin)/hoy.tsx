import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import {
  type RawAttendanceRow,
  currentArTodayStartIso,
  formatArDateTime,
  formatRecordTypeLabel,
} from "@/lib/laborSummary";
import { StatusBadge, TOUCH } from "@/components/ui";
import { flagReasonLabel } from "@/lib/labels";
import { ActionButton, ErrorState, LoadingList } from "@/components/feedback";
import { theme } from "@/lib/theme";

type LocationRow = { id: string; name: string; is_active: boolean };
type ProfileName = { user_id: string; full_name: string };

export default function HoyScreen() {
  const { user, organizationId, setViewAsEmployee } = useAuth();
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [todayRecords, setTodayRecords] = useState<RawAttendanceRow[]>([]);
  const [flagged, setFlagged] = useState<RawAttendanceRow[]>([]);
  const [forgotten, setForgotten] = useState<RawAttendanceRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const todayStart = currentArTodayStartIso();
      const since48h = new Date(Date.now() - 48 * 3600_000).toISOString();

      const [locRes, recRes, memberRes] = await Promise.all([
        supabase
          .from("locations")
          .select("id, name, is_active")
          .eq("organization_id", organizationId)
          .order("name"),
        supabase
          .from("attendance_records")
          .select("id, user_id, location_id, record_type, recorded_at, verification_status, verification_method, flag_reason")
          .gte("recorded_at", since48h)
          .order("recorded_at", { ascending: false })
          .limit(300),
        supabase
          .from("organization_members")
          .select("user_id")
          .eq("organization_id", organizationId)
          .eq("status", "accepted"),
      ]);

      const failed = [locRes, recRes, memberRes].some((res) => res.error);
      setLoadError(failed);
      if (failed) return;
      const locs = locRes.data;
      const recs = recRes.data;
      const members = memberRes.data;

      const activeLocs = ((locs as LocationRow[] | null) ?? []).filter((l) => l.is_active);
      const locIds = new Set(activeLocs.map((l) => l.id));
      const allRecs = ((recs as RawAttendanceRow[] | null) ?? []).filter((r) => locIds.has(r.location_id));

      setLocations(activeLocs);
      setTodayRecords(allRecs.filter((r) => r.recorded_at >= todayStart));
      setFlagged(allRecs.filter((r) => r.verification_status === "flagged"));

      // Detect forgotten exits: latest record per user is entry/pause_fin older than 12 hours
      const latestByUser = new Map<string, RawAttendanceRow>();
      for (const r of allRecs) {
        if (!latestByUser.has(r.user_id)) latestByUser.set(r.user_id, r);
      }
      const openForgotten = Array.from(latestByUser.values()).filter(
        (r) =>
          (r.record_type === "entrada" || r.record_type === "pausa_fin") &&
          Date.now() - Date.parse(r.recorded_at) > 12 * 3600_000,
      );
      setForgotten(openForgotten);

      const memberIds = Array.from(
        new Set([
          ...((members as { user_id: string }[] | null) ?? []).map((m) => m.user_id),
          ...allRecs.map((r) => r.user_id),
        ]),
      );
      if (memberIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", memberIds);
        const map: Record<string, string> = {};
        for (const p of (profs as ProfileName[] | null) ?? []) {
          map[p.user_id] = p.full_name;
        }
        setNames(map);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel("nomia-mobile-hoy")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance_records" },
        () => loadData(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  const reviewFlagged = async (rec: RawAttendanceRow, approve: boolean) => {
    if (!user || !organizationId) return;
    const status = approve ? "approved" : "rejected";
    const { error } = await supabase
      .from("attendance_records")
      .update({
        verification_status: status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", rec.id);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    await supabase.from("attendance_corrections").insert({
      organization_id: organizationId,
      attendance_record_id: rec.id,
      user_id: rec.user_id,
      action: approve ? "approve_flagged" : "reject_flagged",
      previous_value: { verification_status: rec.verification_status },
      new_value: { verification_status: status },
      reason: approve ? "Visado aprobado desde app móvil" : "Fichada rechazada desde app móvil",
      actor_id: user.id,
    });
    loadData();
  };

  const closeForgottenExit = async (rec: RawAttendanceRow) => {
    if (!user || !organizationId) return;
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from("attendance_records").insert({
      user_id: rec.user_id,
      location_id: rec.location_id,
      record_type: "salida",
      recorded_at: nowIso,
      verification_status: "approved",
      verification_method: "manual_admin",
    });

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    await supabase.from("attendance_corrections").insert({
      organization_id: organizationId,
      attendance_record_id: rec.id,
      user_id: rec.user_id,
      action: "close_forgotten_exit",
      new_value: { record_type: "salida", recorded_at: nowIso },
      reason: "Cierre de olvido de salida desde app móvil",
      actor_id: user.id,
    });
    loadData();
  };

  // Compute branch opening status
  const branchStatus = locations.map((loc) => {
    const locRecs = todayRecords.filter((r) => r.location_id === loc.id);
    const latestByUser = new Map<string, string>();
    for (const r of locRecs) {
      if (!latestByUser.has(r.user_id)) latestByUser.set(r.user_id, r.record_type);
    }
    let activeCount = 0;
    let pausedCount = 0;
    for (const state of latestByUser.values()) {
      if (state === "entrada" || state === "pausa_fin") activeCount += 1;
      else if (state === "pausa_inicio") pausedCount += 1;
    }
    return { loc, activeCount, pausedCount, opened: locRecs.length > 0 };
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={theme.primary}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text role="heading" style={styles.title}>Hoy en mi local</Text>
            <Text style={styles.subtitle}>Estado en tiempo real de tus sucursales</Text>
          </View>
          <Pressable accessibilityRole="button" style={styles.switchBtn} onPress={() => setViewAsEmployee(true)}>
            <Ionicons aria-hidden name="qr-code-outline" size={16} color={theme.primary} />
            <Text style={styles.switchBtnText}>Fichar</Text>
          </Pressable>
        </View>

        {loading ? (
          <LoadingList />
        ) : loadError ? (
          <ErrorState
            onRetry={() => {
              setLoading(true);
              loadData();
            }}
          />
        ) : (
          <>
            {flagged.length > 0 || forgotten.length > 0 ? (
              <View style={styles.section}>
                <Text role="heading" style={[styles.sectionTitle, { color: theme.warning }]}>
                  Alertas para resolver ({flagged.length + forgotten.length})
                </Text>

                {flagged.map((rec) => (
                  <View key={rec.id} style={[styles.alertCard, { borderColor: theme.warning }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {names[rec.user_id] ?? "Empleado"} · {formatRecordTypeLabel(rec.record_type)}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {formatArDateTime(rec.recorded_at)} hs ·{" "}
                        {rec.flag_reason ? flagReasonLabel(rec.flag_reason) : "Para revisar"}
                      </Text>
                    </View>
                    <View style={styles.actionRow}>
                      <ActionButton
                        style={[styles.actionBtn, { backgroundColor: theme.successSoft }]}
                        aria-label={`Aprobar la fichada de ${names[rec.user_id] ?? "Empleado"}`}
                        onPress={() => reviewFlagged(rec, true)}
                        label="Aprobar"
                        textStyle={{ color: theme.success, fontWeight: "700", fontSize: 12 }}
                      />
                      <ActionButton
                        style={[styles.actionBtn, { backgroundColor: theme.dangerSoft }]}
                        aria-label={`Rechazar la fichada de ${names[rec.user_id] ?? "Empleado"}`}
                        onPress={() => reviewFlagged(rec, false)}
                        label="Rechazar"
                        textStyle={{ color: theme.danger, fontWeight: "700", fontSize: 12 }}
                      />
                    </View>
                  </View>
                ))}

                {forgotten.map((rec) => (
                  <View key={`f-${rec.id}`} style={[styles.alertCard, { borderColor: theme.danger }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {names[rec.user_id] ?? "Empleado"} · Posible olvido de salida
                      </Text>
                      <Text style={styles.cardMeta}>
                        Entrada abierta desde {formatArDateTime(rec.recorded_at)} hs
                      </Text>
                    </View>
                    <ActionButton
                      style={[styles.actionBtn, { backgroundColor: theme.primarySoft }]}
                      aria-label={`Cerrar salida de ${names[rec.user_id] ?? "Empleado"}`}
                      onPress={() => closeForgottenExit(rec)}
                      label="Cerrar salida ahora"
                      textStyle={{ color: theme.primary, fontWeight: "700", fontSize: 12 }}
                    />
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.section}>
              <Text role="heading" style={styles.sectionTitle}>Aperturas de hoy</Text>
              {branchStatus.length === 0 ? (
                <Text style={styles.empty}>No hay sucursales activas configuradas.</Text>
              ) : (
                branchStatus.map(({ loc, activeCount, pausedCount, opened }) => (
                  <View key={loc.id} style={styles.card}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{loc.name}</Text>
                      <Text style={styles.cardMeta}>
                        {opened
                          ? `${activeCount} presente(s) · ${pausedCount} en pausa`
                          : "Sin aperturas registradas hoy"}
                      </Text>
                    </View>
                    <StatusBadge
                      tone={opened ? "success" : "pending"}
                      label={opened ? "Abierto" : "Sin abrir"}
                    />
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text role="heading" style={styles.sectionTitle}>Movimientos de hoy ({todayRecords.length})</Text>
              {todayRecords.length === 0 ? (
                <Text style={styles.empty}>Aún no hubo fichadas en el día de hoy.</Text>
              ) : (
                todayRecords.slice(0, 30).map((rec) => (
                  <View key={rec.id} style={styles.card}>
                    <Ionicons aria-hidden
                      name={
                        rec.record_type === "entrada"
                          ? "log-in-outline"
                          : rec.record_type === "salida"
                            ? "log-out-outline"
                            : "cafe-outline"
                      }
                      size={20}
                      color={
                        rec.verification_status === "flagged" ? theme.warning : theme.primary
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {names[rec.user_id] ?? "Empleado"} · {formatRecordTypeLabel(rec.record_type)}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {formatArDateTime(rec.recorded_at)} hs
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  scroll: { padding: 18, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: theme.text, fontSize: 23, fontWeight: "800" },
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
  section: { gap: 8 },
  sectionTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 13,
  },
  alertCard: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  cardTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
  cardMeta: { color: theme.muted, fontSize: 12, marginTop: 2 },
  actionRow: { flexDirection: "row", gap: 8 },
  actionBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  empty: { color: theme.muted, fontSize: 13, paddingVertical: 8 },
});
