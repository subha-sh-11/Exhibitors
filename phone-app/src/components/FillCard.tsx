import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ShowToFill } from "../api";
import { clock, shortDay } from "../format";
import { useT } from "../i18n";
import { colors, radius, shadow, space, type } from "../theme";

/**
 * A show that has started and isn't filled in yet: big, with one button, so a manager only has to tap it.
 * `today` and `yesterday` say which day it was in words. Under a day heading, `noDay` leaves the day off.
 */
export function FillCard({
  show,
  today,
  yesterday,
  showTheatre,
  noDay,
  onPress,
}: {
  show: ShowToFill;
  today: string;
  yesterday: string;
  showTheatre: boolean;
  noDay?: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const day = show.date === today ? t("Today") : show.date === yesterday ? t("Yesterday") : shortDay(show.date);
  const late = show.date !== today;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t("Fill now")}: ${show.label}, ${clock(show.time)}, ${show.screenName}, ${day}`}
      style={({ pressed }) => [styles.card, late && styles.late, pressed && { backgroundColor: colors.surface2 }]}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.top}>
          {noDay ? null : <Text style={[styles.day, late && { color: colors.danger }]}>{day} ·</Text>}
          <Ionicons name="time-outline" size={14} color={colors.muted} />
          <Text style={styles.time}>{clock(show.time)}</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>{show.label}</Text>
        <Text style={type.sub} numberOfLines={1}>{[showTheatre ? show.theatreName : null, show.screenName].filter(Boolean).join(" · ")}</Text>
        {show.movieName ? (
          <View style={styles.movie}>
            <Ionicons name="film-outline" size={14} color={colors.muted} />
            <Text style={type.sub} numberOfLines={1}>{show.movieName}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.button}>
        <Ionicons name="create-outline" size={18} color="#fff" />
        <Text style={styles.buttonText}>{t("Fill now")}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginHorizontal: space(4),
    marginTop: space(2),
    padding: space(4),
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    ...shadow,
  },
  late: { borderColor: colors.danger },
  top: { flexDirection: "row", alignItems: "center", gap: space(1) },
  day: { ...type.eyebrow, color: colors.accentText },
  time: { ...type.strong, fontSize: 14, color: colors.muted },
  title: { ...type.title, fontSize: 18 },
  movie: { flexDirection: "row", alignItems: "center", gap: space(1) },
  button: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minWidth: 84,
    minHeight: 64,
    paddingHorizontal: space(3),
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  buttonText: { fontFamily: type.strong.fontFamily, fontSize: 14, fontWeight: "700", color: "#fff" },
});
