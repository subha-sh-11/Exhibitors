import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { UNITS } from "../api";
import { count } from "../format";
import { colors, focusRing, font, radius, space, type } from "../theme";

// Boxes the canteen book's forms share.

/** A labelled box to type in. */
export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
        {...input}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && focusRing]}
      />
    </View>
  );
}

/** What an item is counted in, as buttons to tap. */
export function UnitChooser({ value, onChange }: { value: string; onChange: (unit: string) => void }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>Counted in</Text>
      <View style={styles.chips}>
        {UNITS.map((u) => (
          <Pressable
            key={u}
            onPress={() => onChange(u)}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === u }}
            style={[styles.chip, value === u && styles.chipOn]}
          >
            <Text style={[type.strong, { color: value === u ? colors.accentSoftInk : colors.ink }]}>{u}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A number of an item: whole, or with up to two decimals for kg and litres. */
export const qty = (n: number) => (Number.isInteger(n) ? count(n) : String(Math.round(n * 100) / 100));
/** Digits and one point, two decimals at most. */
export const cleanQty = (v: string) => v.replace(/[^\d.]/g, "").match(/^\d{0,7}(\.\d{0,2})?/)?.[0] ?? "";

/** Whole rupees, as the other amounts are typed. */
export const cleanRupees = (v: string) => v.replace(/\D/g, "").slice(0, 8);

/** What one sells for, which can have paise, such as 7.50. */
export const cleanPrice = cleanQty;

export const Radio = ({ on }: { on: boolean }) => <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? colors.accent : colors.lineStrong} />;

export const formStyles = StyleSheet.create({
  actions: { marginHorizontal: space(4), marginTop: space(5), gap: space(2) },
  hint: { ...type.sub, textAlign: "center", lineHeight: 19 },
});

const styles = StyleSheet.create({
  field: { marginHorizontal: space(4), marginTop: space(4) },
  label: { ...type.caption, fontSize: 12.5, fontWeight: "600", color: colors.ink, marginBottom: space(1.5) },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldFill,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 16,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  chip: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2.5),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
});
