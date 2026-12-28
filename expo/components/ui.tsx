import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { statusLabel } from "@/lib/labels";
import { theme } from "@/lib/theme";

/** Alto mínimo de todo lo que se toca (cubre los 44 pt de iOS y 48 dp de Android). */
export const TOUCH = 48;

export function SectionTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <View style={styles.tabRow} role="tablist" aria-label={label}>
      {tabs.map((t) => {
        const active = value === t.id;
        return (
          <Pressable
            key={t.id}
            role="tab"
            aria-selected={active}
            style={[styles.tab, active && styles.tabActive]}
            onPress={() => onChange(t.id)}
          >
            <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const TONES = {
  success: { color: theme.success, bg: theme.successSoft, icon: "checkmark-circle" },
  warning: { color: theme.warning, bg: theme.warningSoft, icon: "alert-circle" },
  danger: { color: theme.danger, bg: theme.dangerSoft, icon: "close-circle" },
  neutral: { color: theme.muted, bg: theme.surface, icon: "remove-circle" },
  pending: { color: theme.warning, bg: theme.warningSoft, icon: "time" },
} as const;

export type Tone = keyof typeof TONES;

const STATUS_TONE: Record<string, Tone> = {
  approved: "success",
  verified: "success",
  pending: "pending",
  flagged: "warning",
  rejected: "danger",
  cancelled: "neutral",
};

/** El estado siempre con texto e ícono, no solo con color. */
export function StatusBadge({ status, label, tone }: { status?: string; label?: string; tone?: Tone }) {
  const t = TONES[tone ?? STATUS_TONE[status ?? ""] ?? "neutral"];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Ionicons name={t.icon} size={14} color={t.color} aria-hidden />
      <Text style={[styles.badgeText, { color: t.color }]}>{label ?? statusLabel(status ?? "")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  tab: {
    minHeight: TOUCH,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tabActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  tabText: { color: theme.muted, fontWeight: "600", fontSize: 13 },
  tabTextActive: { color: theme.onPrimary, fontWeight: "700" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 12, fontWeight: "700" },
});
