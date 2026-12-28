import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/lib/theme";

export default function AdminTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          height: 66,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="hoy"
        options={{
          title: "Hoy",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="pulse-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="equipo"
        options={{
          title: "Equipo",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="people-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="liquidacion"
        options={{
          title: "Liquidación",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="calculator-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="locales"
        options={{
          title: "Locales",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="storefront-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
