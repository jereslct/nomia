import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
  currentArYearMonth,
  formatArDateTime,
  formatRecordTypeLabel,
  getArMonthBounds,
  summarizeLaborLct,
} from "@/lib/laborSummary";
import {
  type OfflineClockItem,
  type RejectedClockItem,
  clearRejectedScans,
  loadOfflineQueue,
  loadRejectedScans,
} from "@/lib/offlineQueue";
import { theme } from "@/lib/theme";

export default function MisHorasScreen() {
  const { user, syncOfflineNow } = useAuth();
  const [month] = useState(currentArYearMonth());
  const [records, setRecords] = useState<RawAttendanceRow[]>([]);
  const [pending, setPending] = useState<OfflineClockItem[]>([]);
  const [rejected, setRejected] = useState<RejectedClockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const { startIso, endIso } = getArMonthBounds(month);
      const [{ data }, q, rej] = await Promise.all([
        supabase
          .from("attendance_records")
          .select("id, user_id, location_id, record_type, recorded_at, verification_status, verification_method, flag_reason")
          .eq("user_id", user.id)
          .gte("recorded_at", startIso)
          .lte("recorded_at", endIso)
          .order("recorded_at", { ascending: false })
          .limit(200),
        loadOfflineQueue(),
        loadRejectedScans(),
      ]);

      setRecords((data as RawAttendanceRow[] | null) ?? []);
      setPending(q);
      setRejected(rej);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncOfflineNow();
    await loadData();
  };

  const summary = summarizeLaborLct(records);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      >
        <Text style={styles.title}>Mis Horas</Text>
        <Text style={styles.subtitle}>Período {month} · Hora oficial Argentina</Text>

        {loading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
        ) : (
          <>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Normales</Text>
                <Text style={styles.kpiVal}>{summary.normalHours.toFixed(1)}h</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Extras 50%</Text>
                <Text style={[styles.kpiVal, { color: theme.primary }]}>
                  {summary.extra50Hours.toFixed(1)}h
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Extras 100%</Text>
                <Text style={[styles.kpiVal, { color: theme.warning }]}>
                  {summary.extra100Hours.toFixed(1)}h
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Nocturnas</Text>
                <Text style={styles.kpiVal}>{summary.nightHours.toFixed(1)}h</Text>
              </View>
            </View>

            {pending.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Cola offline cifrada ({pending.length})</Text>
                {pending.map((item) => (
                  <View key={item.request_id} style={[styles.row, { borderColor: theme.warning }]}>
                    <Ionicons name="cloud-offline-outline" size={20} color={theme.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{formatRecordTypeLabel(item.desired_event)}</Text>
                      <Text style={styles.rowMeta}>{formatArDateTime(item.captured_at)} hs</Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: theme.warningSoft }]}>
                      <Text style={[styles.badgeText, { color: theme.warning }]}>Pendiente</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {rejected.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Rechazadas al sincronizar</Text>
                  <Pressable accessibilityRole="button"
                    onPress={async () => {
                      await clearRejectedScans();
                      setRejected([]);
                    }}
                  >
                    <Text style={styles.linkText}>Limpiar</Text>
                  </Pressable>
                </View>
                {rejected.map((item) => (
                  <View key={item.request_id} style={[styles.row, { borderColor: theme.danger }]}>
                    <Ionicons name="alert-circle-outline" size={20} color={theme.danger} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.message}</Text>
                      <Text style={styles.rowMeta}>{formatArDateTime(item.captured_at)} hs</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Historial reciente</Text>
              {records.length === 0 ? (
                <Text style={styles.empty}>Todavía no registraste fichadas este mes.</Text>
              ) : (
                records.slice(0, 40).map((rec) => {
                  const flagged = rec.verification_status === "flagged";
                  return (
                    <View key={rec.id} style={styles.row}>
                      <Ionicons
                        name={
                          rec.record_type === "entrada"
                            ? "log-in-outline"
                            : rec.record_type === "salida"
                              ? "log-out-outline"
                              : "cafe-outline"
                        }
                        size={20}
                        color={flagged ? theme.warning : theme.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {formatRecordTypeLabel(rec.record_type)}
                        </Text>
                        <Text style={styles.rowMeta}>{formatArDateTime(rec.recorded_at)} hs</Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: flagged ? theme.warningSoft : theme.successSoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: flagged ? theme.warning : theme.success },
                          ]}
                        >
                          {flagged ? "Con alerta" : "Verificada"}
                        </Text>
                      </View>
                    </View>
                  );
                })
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
  title: { color: theme.text, fontSize: 24, fontWeight: "800" },
  subtitle: { color: theme.muted, fontSize: 13, marginTop: -10 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiCard: {
    width: "48%",
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 4,
  },
  kpiLabel: { color: theme.muted, fontSize: 12, fontWeight: "600" },
  kpiVal: { color: theme.text, fontSize: 22, fontWeight: "800" },
  section: { gap: 8 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  linkText: { color: theme.primary, fontSize: 13, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
  },
  rowTitle: { color: theme.text, fontSize: 14, fontWeight: "600" },
  rowMeta: { color: theme.muted, fontSize: 12, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  empty: { color: theme.muted, fontSize: 14, paddingVertical: 14 },
});
