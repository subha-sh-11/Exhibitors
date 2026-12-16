import { Pressable, StyleSheet, Text, View } from "react-native";
import { clock } from "../format";
import { colors, space, type } from "../theme";

const pad = (n: number) => String(n).padStart(2, "0");
const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
/** 13 → "1 PM", 0 → "12 AM" */
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/** "45 min later than usual", "1 hr 15 min earlier than usual", or "The usual time". */
export function shiftText(time: string, usualTime: string) {
  // Within half a day either way, so a show moved past midnight reads as later, not earlier.
  const diff = ((toMinutes(time) - toMinutes(usualTime) + 1440 + 720) % 1440) - 720;
  if (diff === 0) return "The usual time";
  const n = Math.abs(diff);
  const amount = [n >= 60 ? `${Math.floor(n / 60)} hr` : null, n % 60 ? `${n % 60} min` : null].filter(Boolean).join(" ");
  return `${amount} ${diff > 0 ? "later" : "earlier"} than usual`;
}

/**
 * A start time set with taps: the hour, from one before the usual time to three after (past
 * midnight for a late show), then the minutes in fives.
 */
export function TimeChooser({ value, usualTime, onChange }: { value: string; usualTime: string; onChange: (hhmm: string) => void }) {
  const [hour, minute] = value.split(":").map(Number);
  const usualHour = Number(usualTime.split(":")[0]);
  // Hours in order from the usual one, so a late show's 12 AM comes after its 11 PM.
  const offset = (h: number) => ((h - usualHour + 24 + 12) % 24) - 12;
  const hours = [-1, 0, 1, 2, 3].map((d) => (usualHour + d + 24) % 24);
  // A time already set outside that range, such as one sent before the timings changed, stays on show.
  if (!hours.includes(hour)) hours.push(hour);
  hours.sort((a, b) => offset(a) - offset(b));
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ gap: space(1.5) }}>
        <Text style={type.caption}>Hour</Text>
        <View style={styles.wrap}>
          {hours.map((h) => (
            <Chip key={h} label={hourLabel(h)} on={h === hour} onPress={() => onChange(`${pad(h)}:${pad(minute)}`)} size="wide" />
          ))}
        </View>
      </View>
      <View style={{ gap: space(1.5) }}>
        <Text style={type.caption}>Minutes</Text>
        <View style={styles.wrap}>
          {MINUTES.map((m) => (
            <Chip key={m} label={`:${pad(m)}`} on={m === minute} onPress={() => onChange(`${pad(hour)}:${pad(m)}`)} />
          ))}
        </View>
      </View>
      <Text style={type.body}>
        Starts at <Text style={{ fontWeight: "700" }}>{clock(value)}</Text>
        <Text style={type.sub}> · {shiftText(value, usualTime)}</Text>
      </Text>
    </View>
  );
}

/** One tap-to-choose option. */
export function Chip({ label, on, onPress, size = "narrow" }: { label: string; on: boolean; onPress: () => void; size?: "narrow" | "wide" | "fit" }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, size === "fit" ? styles.fit : size === "wide" ? styles.wide : styles.narrow, on && styles.on, pressed && !on && styles.pressed]}
    >
      <Text style={[styles.label, on && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space(1.5) },
  chip: {
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space(2),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  // Six minute chips to a row, and the hours a little wider.
  narrow: { flexBasis: "14%", flexGrow: 1 },
  wide: { flexBasis: "17%", flexGrow: 1 },
  fit: { paddingHorizontal: space(3.5) },
  on: { borderColor: colors.ink, backgroundColor: colors.ink },
  pressed: { backgroundColor: colors.surface2 },
  label: { ...type.body, fontWeight: "600", color: colors.ink },
});
