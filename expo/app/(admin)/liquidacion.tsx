import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import {
  type LaborSummaryTotals,
  type RawAttendanceRow,
  currentArYearMonth,
  getArMonthBounds,
  summarizeLaborLct,
} from "@/lib/laborSummary";
import { TOUCH } from "@/components/ui";
import { formatMonth } from "@/lib/labels";
import { ActionButton, EmptyState, ErrorState, LoadingList } from "@/components/feedback";
import { theme } from "@/lib/theme";

type EmployeePayrollRow = {
  userId: string;
  name: string;
  summary: LaborSummaryTotals;
};

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function LiquidacionScreen() {
  const { organizationId } = useAuth();
  const [month, setMonth] = useState(currentArYearMonth());
  const [rows, setRows] = useState<EmployeePayrollRow[]>([]);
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
      const { startIso, endIso } = getArMonthBounds(month);
      const [locRes, recRes] = await Promise.all([
        supabase.from("locations").select("id").eq("organization_id", organizationId),
        supabase
          .from("attendance_records")
          .select("id, user_id, location_id, record_type, recorded_at, verification_status")
          .gte("recorded_at", startIso)
          .lte("recorded_at", endIso)
          .order("recorded_at", { ascending: true })
          .limit(2000),
      ]);

      const failed = Boolean(locRes.error || recRes.error);
      setLoadError(failed);
      if (failed) return;
      const locs = locRes.data;
      const recs = recRes.data;

      const locIds = new Set(((locs as { id: string }[] | null) ?? []).map((l) => l.id));
      const grouped = new Map<string, RawAttendanceRow[]>();
      for (const r of (recs as RawAttendanceRow[] | null) ?? []) {
        if (!locIds.has(r.location_id)) continue;
        const arr = grouped.get(r.user_id) ?? [];
        arr.push(r);
        grouped.set(r.user_id, arr);
      }

      const userIds = Array.from(grouped.keys());
      const names = new Map<string, string>();
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", userIds);
        for (const p of (profs as { user_id: string; full_name: string }[] | null) ?? []) {
          names.set(p.user_id, p.full_name);
        }
      }

      const computed: EmployeePayrollRow[] = userIds
        .map((uid) => ({
          userId: uid,
          name: names.get(uid) ?? "Empleado",
          summary: summarizeLaborLct(grouped.get(uid) ?? []),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

      setRows(computed);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId, month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const shareCsv = async () => {
    const header = "Empleado,Normales,Extras50,Extras100,Nocturnas,AlertasDescanso12h";
    const lines = rows.map(
      (r) =>
        `"${r.name.replace(/"/g, '""')}",${r.summary.normalHours},${r.summary.extra50Hours},${r.summary.extra100Hours},${r.summary.nightHours},${r.summary.restAlerts}`,
    );
    await Share.share({
      title: `Nomia Pre-liquidación ${month}`,
      message: [header, ...lines].join("\n"),
    });
  };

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
        <Text role="heading" style={styles.title}>Liquidación LCT</Text>
        <Text style={styles.subtitle}>Ley 11.544 · Extras 50%/100%, nocturnas y descanso 12h</Text>

        <View style={styles.monthBar}>
          <Pressable accessibilityRole="button" style={styles.monthBtn} aria-label="Mes anterior" onPress={() => setMonth((m) => shiftMonth(m, -1))}>
            <Ionicons aria-hidden name="chevron-back" size={20} color={theme.text} />
          </Pressable>
          <Text style={styles.monthText} aria-live="polite">{formatMonth(month)}</Text>
          <Pressable accessibilityRole="button" style={styles.monthBtn} aria-label="Mes siguiente" onPress={() => setMonth((m) => shiftMonth(m, 1))}>
            <Ionicons aria-hidden name="chevron-forward" size={20} color={theme.text} />
          </Pressable>
        </View>

        <ActionButton style={styles.shareBtn} onPress={shareCsv} disabled={loadError || rows.length === 0}
          label="Compartir resumen CSV al contador"
          textStyle={styles.shareBtnText}
          icon={<Ionicons aria-hidden name="share-outline" size={18} color={theme.onPrimary} />}
        />

        {loading ? (
          <LoadingList />
        ) : loadError ? (
          <ErrorState
            onRetry={() => {
              setLoading(true);
              loadData();
            }}
          />
        ) : rows.length === 0 ? (
          <EmptyState text={`No hay fichadas en ${formatMonth(month)}.`} />
        ) : (
          rows.map((row) => (
            <View key={row.userId} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{row.name}</Text>
                {row.summary.restAlerts > 0 ? (
                  <View style={styles.alertPill}>
                    <Text style={styles.alertPillText}>
                      {row.summary.restAlerts} descanso(s) de menos de 12 h
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.statsRow}>
                <Text style={styles.stat}>Normales: {row.summary.normalHours.toFixed(1)}h</Text>
                <Text style={[styles.stat, { color: theme.primary }]}>
                  50%: {row.summary.extra50Hours.toFixed(1)}h
                </Text>
                <Text style={[styles.stat, { color: theme.warning }]}>
                  100%: {row.summary.extra100Hours.toFixed(1)}h
                </Text>
                <Text style={styles.stat}>Nocturnas: {row.summary.nightHours.toFixed(1)}h</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  scroll: { padding: 18, gap: 14 },
  title: { color: theme.text, fontSize: 23, fontWeight: "800" },
  subtitle: { color: theme.muted, fontSize: 12, marginTop: -10 },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 8,
  },
  monthBtn: { width: TOUCH, height: TOUCH, alignItems: "center", justifyContent: "center", padding: 8, borderRadius: 10, backgroundColor: theme.surface },
  monthText: { color: theme.text, fontSize: 17, fontWeight: "800" },
  shareBtn: {
    minHeight: TOUCH,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  shareBtnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  cardHeader: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  alertPill: {
    backgroundColor: theme.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  alertPillText: { color: theme.danger, fontSize: 12, fontWeight: "700" },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { fontVariant: ["tabular-nums"], color: theme.muted, fontSize: 13, fontWeight: "600" },
});
