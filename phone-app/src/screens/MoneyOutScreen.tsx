import { Ionicons } from "@expo/vector-icons";
import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, MONEY_OUT } from "../api";
import { Button, Row, Section } from "../components/ui";
import { fromDay, longDate, typedRupees } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, focusRing, font, radius, space, tabular, type } from "../theme";

/** Money going out of a theatre: how much, and what for. With an entry, it corrects or removes that one. */
export default function MoneyOutScreen({ navigation, route }: ScreenProps<"MoneyOut">) {
  const t = useT();
  const { theatreId, date, entry } = route.params;
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [kind, setKind] = useState(entry?.kind ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [focused, setFocused] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askRemove, setAskRemove] = useState(false);

  useLayoutEffect(() => {
    if (entry) navigation.setOptions({ title: t("Correct money out") });
  }, [entry, navigation, t]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
      setBusy(false);
    }
  };
  const input = { date, amount: Number(amount), kind, note: note.trim() };
  const ready = !!Number(amount) && !!kind && (kind !== "other" || !!note.trim());
  const box = (name: string) => [styles.input, focused === name && focusRing];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={type.sub}>{longDate(fromDay(date))}</Text>
          <Text style={[styles.label, { marginTop: space(4) }]}>{t("Amount")} ₹</Text>
          <TextInput
            value={typedRupees(amount)}
            onChangeText={(v) => setAmount(v.replace(/\D/g, "").slice(0, 8))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder="0"
            placeholderTextColor={colors.faint}
            accessibilityLabel={`${t("Amount")} ₹`}
            onFocus={() => setFocused("amount")}
            onBlur={() => setFocused("")}
            style={[box("amount"), tabular, { fontSize: 20 }]}
          />
        </View>

        <Section title={t("What was it for?")}>
          {MONEY_OUT.map((k) => (
            <Row
              key={k.key}
              title={t(k.title)}
              onPress={() => setKind(k.key)}
              chevron={false}
              right={<Ionicons name={kind === k.key ? "radio-button-on" : "radio-button-off"} size={20} color={kind === k.key ? colors.accent : colors.lineStrong} />}
            />
          ))}
        </Section>

        <View style={styles.field}>
          <Text style={styles.label}>{kind === "other" ? t("Note") : `${t("Note")} (optional)`}</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={200}
            placeholder="Who it was paid to, or the bill number"
            placeholderTextColor={colors.faint}
            accessibilityLabel={t("Note")}
            onFocus={() => setFocused("note")}
            onBlur={() => setFocused("")}
            style={box("note")}
          />
        </View>

        <View style={styles.actions}>
          {kind === "other" && !note.trim() ? <Text style={styles.hint}>Write a note saying what it was for.</Text> : null}
          {error ? <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text> : null}
          <Button
            title={entry ? t("Save changes") : t("Add money out")}
            onPress={() => run(() => (entry ? api.correctMoneyOut(theatreId, entry.id, input) : api.addMoneyOut(theatreId, input)))}
            loading={busy && !askRemove}
            disabled={!ready || busy}
          />
          {entry && !askRemove ? <Button title={t("Remove this")} variant="plain" onPress={() => setAskRemove(true)} disabled={busy} /> : null}
          {entry && askRemove ? (
            <>
              <Text style={styles.hint}>This takes it off the cash book. The admin can still see that it was there.</Text>
              <Button title={t("Yes, remove it")} variant="plain" onPress={() => run(() => api.removeMoneyOut(theatreId, entry.id))} loading={busy} />
              <Button title={t("Keep it")} variant="plain" onPress={() => setAskRemove(false)} disabled={busy} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  field: { marginHorizontal: space(4), marginTop: space(4) },
  label: { ...type.caption, fontSize: 12.5, fontWeight: "600", color: colors.ink, marginBottom: space(1.5) },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 14,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
  actions: { marginHorizontal: space(4), marginTop: space(5), gap: space(2) },
  hint: { ...type.sub, textAlign: "center", lineHeight: 19 },
});
