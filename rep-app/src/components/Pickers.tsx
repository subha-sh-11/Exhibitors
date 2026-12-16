import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../auth";
import { useLang, type Lang } from "../i18n";
import { colors, space, type } from "../theme";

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

/** Theatre chips for reps who cover more than one theatre. Renders nothing otherwise. */
export function TheatreSwitch() {
  const { me, theatreId, setTheatreId } = useAuth();
  if (!me || me.theatres.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
      {me.theatres.map((t) => {
        const on = t.id === theatreId;
        return (
          <Pressable key={t.id} onPress={() => setTheatreId(t.id)} style={[styles.chip, on && styles.chipOn]}>
            <Text style={[styles.label, { fontSize: 12.5, color: on ? colors.bg : colors.muted }]}>{t.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
