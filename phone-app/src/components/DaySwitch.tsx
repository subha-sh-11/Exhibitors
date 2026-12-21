import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { daysBetween, shiftDay, weekdayDay } from "../format";
import { useT } from "../i18n";
import { colors, hairline, radius, space, type } from "../theme";

/** How far back a missed show can be entered from here. Older days open from History. */
export const DAYS_BACK = 7;

/**
 * The day on the screen, with ‹ › to go back a few days and forward to today. A late show often
 * ends after midnight, so yesterday has to be one tap away.
 */
export function DaySwitch({ date, today, onChange }: { date: string; today: string; onChange: (day: string) => void }) {
  const t = useT();
  const ago = daysBetween(date, today);
  return (
    <View style={styles.wrap}>
      <Arrow icon="chevron-back" label="Day before" off={ago >= DAYS_BACK} onPress={() => onChange(shiftDay(date, -1))} />
      <View style={styles.middle}>
        <Text style={type.strong}>{ago === 0 ? t("Today") : ago === 1 ? t("Yesterday") : `${ago} days ago`}</Text>
        <Text style={[type.caption, ago > 0 && { color: colors.accentText }]}>{weekdayDay(date)}</Text>
      </View>
      <Arrow icon="chevron-forward" label="Next day" off={ago <= 0} onPress={() => onChange(shiftDay(date, 1))} />
    </View>
  );
}

function Arrow({ icon, label, off, onPress }: { icon: "chevron-back" | "chevron-forward"; label: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && { backgroundColor: colors.surface2 }, off && { opacity: 0.25 }]}
    >
      <Ionicons name={icon} size={22} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    marginHorizontal: space(4),
    marginTop: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: hairline,
    borderColor: colors.separator,
  },
  arrow: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  middle: { flex: 1, alignItems: "center", gap: 2, paddingVertical: space(2) },
});
