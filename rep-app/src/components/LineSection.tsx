import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { count, inr } from "../format";
import { useT } from "../i18n";
import { colors, focusRing, font, hairline, radius, shadow, space, tabular, type } from "../theme";
import { Button } from "./ui";

// The ticket, canteen, parking and other income rows of one show: a price and a count each.

/** Typed values stay as text, so "12." can be typed on the way to 12.50. */
export type Line = { name: string; price: string; count: string; spaces: number | null };

const MAX_LINES = 40;
const MAX_PRICE = 100000;
const MAX_COUNT = 100000;

/** A price or count as it's shown in its box: 25.5 reads as 25.50. */
export const textOf = (n: number | null) => (n === null ? "" : Number.isInteger(n) ? String(n) : n.toFixed(2));
export const numberOf = (s: string) => (s === "" ? null : Number(s));
/** Worked out in paise, so 25.50 × 3 comes to exactly 76.50. */
export const amountOf = (l: Line) => Math.round(Number(l.price || 0) * Number(l.count || 0) * 100) / 100;
export const totalOf = (lines: Line[]) => Math.round(lines.reduce((n, l) => n + amountOf(l), 0) * 100) / 100;
const overSpaces = (l: Line) => l.spaces !== null && l.spaces > 0 && Number(l.count || 0) > l.spaces;

/** What has to be put right before these lines can be sent, or null. */
export function lineProblem(lines: Line[]): string | null {
  for (const l of lines) {
    if (Number(l.count) > 0 && l.price === "") return `Enter the price charged for ${l.name}.`;
    if (Number(l.price) > MAX_PRICE || Number(l.count) > MAX_COUNT) return `${l.name} looks too high. Check it.`;
  }
  return null;
}

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 7);
/** Digits with one dot and up to two places after it. */
function money(v: string) {
  const [whole, ...rest] = v.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${whole || "0"}.${rest.join("").slice(0, 2)}` : whole.slice(0, 7);
}

export function LineSection({
  title,
  priceLabel,
  countLabel,
  addLabel,
  namePlaceholder,
  empty,
  lines,
  locked,
  onChange,
}: {
  title: string;
  priceLabel: string;
  countLabel: string;
  addLabel: string;
  namePlaceholder: string;
  empty: string;
  lines: Line[];
  locked: boolean;
  onChange: (lines: Line[]) => void;
}) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const clean = name.replace(/\s+/g, " ").trim();
  const taken = lines.some((l) => l.name.toLowerCase() === clean.toLowerCase());
  const edit = (i: number, patch: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const add = () => {
    if (!clean || taken) return;
    onChange([...lines, { name: clean, price: "", count: "", spaces: null }]);
    setName("");
    setAdding(false);
  };

  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.title, tabular]}>{inr(totalOf(lines))}</Text>
      </View>
      <View style={styles.group}>
        {lines.length ? (
          <View style={[styles.row, styles.head]}>
            <View style={{ flex: 1 }} />
            <Text style={[styles.colLabel, styles.price]}>{priceLabel}</Text>
            <Text style={[styles.colLabel, styles.count]}>{countLabel}</Text>
          </View>
        ) : (
          <Text style={[type.sub, { padding: space(4) }]}>{empty}</Text>
        )}
        {lines.map((l, i) => (
          <View key={l.name} style={[styles.row, styles.line]}>
            <View style={{ flex: 1 }}>
              <Text style={type.strong}>{l.name}</Text>
              {overSpaces(l) ? (
                <Text style={[type.caption, { color: colors.danger }]}>More than the {count(l.spaces ?? 0)} spaces</Text>
              ) : (
                <Text style={[type.caption, tabular]}>
                  {amountOf(l) ? inr(amountOf(l)) : l.spaces ? t("{n} spaces", { n: count(l.spaces) }) : " "}
                </Text>
              )}
            </View>
            <NumberBox
              label={`${priceLabel}, ${l.name}`}
              value={l.price}
              locked={locked}
              style={styles.price}
              keyboard="decimal-pad"
              onChange={(v) => edit(i, { price: money(v) })}
            />
            <NumberBox
              label={`${countLabel}, ${l.name}`}
              value={l.count}
              locked={locked}
              style={styles.count}
              keyboard="number-pad"
              onChange={(v) => edit(i, { count: digits(v) })}
            />
          </View>
        ))}

        {locked || lines.length >= MAX_LINES ? null : adding ? (
          <View style={[styles.line, { padding: space(4), gap: space(2) }]}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={namePlaceholder}
              placeholderTextColor={colors.faint}
              maxLength={60}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={add}
              accessibilityLabel={addLabel}
              style={[styles.input, { textAlign: "left", paddingHorizontal: space(3) }]}
            />
            {taken && clean ? <Text style={[type.caption, { color: colors.danger }]}>{clean} is already on the list.</Text> : null}
            <View style={{ flexDirection: "row", gap: space(2) }}>
              <View style={{ flex: 1 }}>
                <Button
                  title={t("Cancel")}
                  variant="plain"
                  onPress={() => {
                    setAdding(false);
                    setName("");
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button title={t("Add")} onPress={add} disabled={!clean || taken} />
              </View>
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAdding(true)}
            style={({ pressed }) => [styles.line, styles.add, pressed && { backgroundColor: colors.surface2 }]}
          >
            <Text style={[type.strong, { color: colors.accentText }]}>{addLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function NumberBox(props: {
  label: string;
  value: string;
  locked: boolean;
  style: object;
  keyboard: "decimal-pad" | "number-pad";
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  if (props.locked) {
    return <Text style={[type.body, tabular, props.style, { textAlign: "right" }]}>{props.value || "0"}</Text>;
  }
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChange}
      keyboardType={props.keyboard}
      inputMode={props.keyboard === "decimal-pad" ? "decimal" : "numeric"}
      accessibilityLabel={props.label}
      selectTextOnFocus
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.input, tabular, props.style, focused && focusRing]}
    />
  );
}

const styles = StyleSheet.create({
  section: { marginHorizontal: space(4), marginTop: space(5) },
  titleRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: space(2.5) },
  title: { ...type.title, fontSize: 15 },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
    ...shadow,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(4) },
  head: { paddingTop: space(3), paddingBottom: space(1.5) },
  colLabel: { ...type.caption, textAlign: "right" },
  line: { paddingVertical: space(2), borderTopWidth: hairline, borderTopColor: colors.separator },
  price: { width: 84 },
  count: { width: 76 },
  add: { minHeight: 46, justifyContent: "center", paddingHorizontal: space(4) },
  input: {
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space(2),
    textAlign: "right",
    fontFamily: font,
    fontSize: 15,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
});
