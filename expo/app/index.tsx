import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { theme } from "@/lib/theme";

export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={theme.primary} aria-label="Cargando" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg, alignItems: "center", justifyContent: "center" },
});
