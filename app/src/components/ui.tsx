import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font, MAX_WIDTH, space } from "@/theme";

export function Screen(
  { children, title, refreshing, onRefresh }: {
    children: ReactNode;
    title?: string;
    refreshing?: boolean;
    onRefresh?: () => void;
  },
) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{ paddingTop: insets.top + space(2), paddingBottom: space(6) }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <View style={styles.column}>
        {title ? <Text style={styles.title} accessibilityRole="header">{title}</Text> : null}
        {children}
      </View>
    </ScrollView>
  );
}

export function Button(
  { label, onPress, kind = "primary", busy, disabled }: {
    label: string;
    onPress: () => void;
    kind?: "primary" | "secondary" | "quiet";
    busy?: boolean;
    disabled?: boolean;
  },
) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        kind === "primary" && styles.btnPrimary,
        kind === "secondary" && styles.btnSecondary,
        kind === "quiet" && styles.btnQuiet,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {busy
        ? <ActivityIndicator color={kind === "primary" ? "#fff" : color.denim} />
        : <Text style={[styles.btnText, kind !== "primary" && { color: color.denim }]}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor={color.muted} style={[styles.input, style]} {...rest} />
    </View>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) {
  return (
    <View style={[styles.notice, tone === "error" && { borderColor: color.warn }]}>
      <Text style={[styles.body, tone === "error" && { color: color.warn }]}>{children}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  column: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", paddingHorizontal: space(2), gap: space(2) },
  title: { fontFamily: font.black, fontSize: 32, color: color.ink, letterSpacing: -0.5 },
  h2: { fontFamily: font.bold, fontSize: 18, color: color.ink },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: color.ink },
  muted: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: color.muted },
  card: {
    backgroundColor: color.surface,
    borderRadius: 14,
    padding: space(2),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: space(2),
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { backgroundColor: color.denim },
  btnSecondary: { backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.denim },
  btnQuiet: { backgroundColor: "transparent" },
  btnText: { fontFamily: font.semibold, fontSize: 16, color: "#fff" },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
  },
  chipActive: { backgroundColor: color.denim, borderColor: color.denim },
  chipText: { fontFamily: font.medium, fontSize: 14, color: color.ink },
  fieldLabel: { fontFamily: font.medium, fontSize: 13, color: color.muted },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    paddingHorizontal: 14,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.ink,
  },
  notice: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    padding: space(2),
  },
});
