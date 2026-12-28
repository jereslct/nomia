import React, { useCallback, useEffect, useState } from "react";
import {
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
import { StatusBadge, TOUCH } from "@/components/ui";
import { formatMonth } from "@/lib/labels";
import { EmptyState, ErrorState, LoadingList } from "@/components/feedback";
import { theme } from "@/lib/theme";

export default function MisHorasScreen() {
  const { user, syncOfflineNow } = useAuth();
  const [month] = useState(currentArYearMonth());
  const [records, setRecords] = useState<RawAttendanceRow[]>([]);
  const [pending, setPending] = useState<OfflineClockItem[]>([]);
  const [rejected, setRejected] = useState<RejectedClockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const { startIso, endIso } = getArMonthBounds(month);
      const [{ data, error }, q, rej] = await Promise.all([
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

      // La cola local se muestra aunque falle la red.
      setPending(q);
      setRejected(rej);
      setLoadError(Boolean(error));
      if (!error) setRecords((data as RawAttendanceRow[] | null) ?? []);
    } catch {
      setLoadError(true);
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
        <Text role="heading" style={styles.title}>Mis Horas</Text>
        <Text style={styles.subtitle}>Período: {formatMonth(month)} · Hora de Argentina</Text>

        {loading ? (
          <LoadingList />
        ) : (
          <>
            {loadError ? (
              <ErrorState
                onRetry={() => {
                  setLoading(true);
                  loadData();
                }}
              />
            ) : (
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
            )}

            {pending.length > 0 ? (
              <View style={styles.section}>
                <Text role="heading" style={styles.sectionTitle}>Fichadas sin enviar ({pending.length})</Text>
                {pending.map((item) => (
                  <View key={item.request_id} style={[styles.row, { borderColor: theme.warning }]}>
                    <Ionicons aria-hidden name="cloud-offline-outline" size={20} color={theme.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{formatRecordTypeLabel(item.desired_event)}</Text>
                      <Text style={styles.rowMeta}>{formatArDateTime(item.captured_at)} hs</Text>
                    </View>
                    <StatusBadge tone="pending" label="Pendiente" />
                  </View>
                ))}
              </View>
            ) : null}

            {rejected.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text role="heading" style={styles.sectionTitle}>Rechazadas al sincronizar</Text>
                  <Pressable
                    accessibilityRole="button"
                    aria-label="Limpiar las fichadas rechazadas"
                    style={styles.clearBtn}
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
                    <Ionicons aria-hidden name="alert-circle-outline" size={20} color={theme.danger} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.message}</Text>
                      <Text style={styles.rowMeta}>{formatArDateTime(item.captured_at)} hs</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {loadError ? null : (
              <View style={styles.section}>
                <Text role="heading" style={styles.sectionTitle}>Historial reciente</Text>
                {records.length === 0 ? (
                  <EmptyState text="Todavía no registraste fichadas este mes." />
                ) : (
                  records.slice(0, 40).map((rec) => {
                    const flagged = rec.verification_status === "flagged";
                    return (
                      <View key={rec.id} style={styles.row}>
                        <Ionicons aria-hidden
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
                        <StatusBadge status={rec.verification_status || "verified"} />
                      </View>
                    );
                  })
                )}
              </View>
            )}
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
  kpiVal: { fontVariant: ["tabular-nums"], color: theme.text, fontSize: 22, fontWeight: "800" },
  section: { gap: 8 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  clearBtn: { minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 12 },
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
});
