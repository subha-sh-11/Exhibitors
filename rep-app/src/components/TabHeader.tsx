import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, font, hairline, space, type } from "../theme";

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, size = 38 }: { name?: string | null; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color: colors.accentText, fontFamily: font, fontWeight: "600", fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

/** Top bar for the tab screens, like the dashboard's: the mark, a small line above the page title, and an action. */
export function TabHeader({ title, overline, right }: { title: string; overline?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + space(2.5) }]}>
      <View style={styles.mark}>
        <MaterialCommunityIcons name="movie-roll" size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {overline ? <Text style={styles.overline} numberOfLines={1}>{overline}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2.5),
    paddingHorizontal: space(4),
    paddingBottom: space(2.5),
    backgroundColor: colors.surface,
    borderBottomWidth: hairline,
    borderBottomColor: colors.separator,
  },
  mark: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  overline: { ...type.caption, fontSize: 11.5, marginTop: 1 },
  title: { ...type.title, fontSize: 17 },
  avatar: { backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
});
