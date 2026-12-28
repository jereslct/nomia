import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "@/lib/theme";

export default function EmployeeTabsLayout() {
  // Con alto fijo, la barra no suma sola el margen del indicador de inicio del teléfono.
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          height: 72 + bottom,
          paddingBottom: 8 + bottom,
          paddingTop: 6,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="fichar"
        options={{
          title: "Fichar",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="qr-code-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="mis-horas"
        options={{
          title: "Mis Horas",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="time-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="carpeta"
        options={{
          title: "Mi Carpeta",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="folder-open-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{
          title: "Perfil",
          tabBarIcon: ({ color, size }) => (
            <Ionicons aria-hidden name="person-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
