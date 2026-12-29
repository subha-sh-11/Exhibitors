import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { TheatreRef } from "../api";
import { useAuth } from "../auth";
import { useLang, useT, type Lang } from "../i18n";
import { colors, focusRing, font, radius, space, type } from "../theme";

/** With more theatres than this, there's a box to find one. */
export const MANY = 8;
/** The most theatres listed at once. */
const MOST = 30;

/** The theatres whose name or place has these letters, and how many more there are than fit. */
export function matching<T>(all: T[], find: string, theatreOf: (x: T) => TheatreRef): { list: T[]; more: number } {
  const words = find.trim().toLowerCase();
  const found = words
    ? all.filter((x) => {
        const t = theatreOf(x);
        return `${t.name} ${t.station} ${t.area}`.toLowerCase().includes(words);
      })
    : all;
  return { list: found.slice(0, MOST), more: Math.max(0, found.length - MOST) };
}

export function FindBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={t("Find a theatre")}
      placeholderTextColor={colors.faint}
      accessibilityLabel={t("Find a theatre")}
      autoCorrect={false}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.find, focused && focusRing]}
    />
  );
}

/** EN / తెలుగు switch shown in the tab headers. */
export function LangToggle() {
  const { lang, setLang } = useLang();
  const options: [Lang, string][] = [
    ["en", "EN"],
    ["te", "తెలుగు"],
  ];
  return (
    <View style={styles.segment}>
      {options.map(([value, label]) => (
        <Pressable
          key={value}
          onPress={() => setLang(value)}
          style={[styles.segmentItem, lang === value && styles.segmentOn]}
          accessibilityRole="button"
          accessibilityState={{ selected: lang === value }}
        >
          <Text style={[styles.label, { color: lang === value ? colors.bg : colors.muted }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Theatre chips, with a box to find one when there are many. Renders nothing for a single theatre. */
export function TheatreSwitch() {
  const { me, theatreId, setTheatreId } = useAuth();
  const [find, setFind] = useState("");
  if (!me || me.theatres.length < 2) return null;
  const chosen = me.theatres.find((x) => x.id === theatreId);
  // The chosen one comes first, so it's never out of sight.
  const { list } = matching([...(chosen ? [chosen] : []), ...me.theatres.filter((x) => x !== chosen)], find, (x) => x);
  const chips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
      {list.map((t) => {
        const on = t.id === theatreId;
        return (
          <Pressable key={t.id} onPress={() => setTheatreId(t.id)} style={[styles.chip, on && styles.chipOn]}>
            <Text style={[styles.label, { fontSize: 12.5, color: on ? colors.bg : colors.muted }]}>{t.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
  if (me.theatres.length <= MANY) return chips;
  return (
    <>
      <FindBox value={find} onChange={setFind} />
      {chips}
    </>
  );
}

const styles = StyleSheet.create({
  find: {
    height: 44,
    marginHorizontal: space(4),
    marginTop: space(4),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldFill,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 14,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
  segment: {
    flexDirection: "row",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: 999,
    padding: 2,
  },
  segmentItem: { paddingHorizontal: space(2.5), paddingVertical: space(1), borderRadius: 999 },
  segmentOn: { backgroundColor: colors.ink },
  label: { ...type.caption, fontWeight: "600" },
  chips: { gap: space(1.5), paddingHorizontal: space(4), paddingTop: space(3), alignItems: "flex-start" },
  chip: {
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.ink, backgroundColor: colors.ink },
});
