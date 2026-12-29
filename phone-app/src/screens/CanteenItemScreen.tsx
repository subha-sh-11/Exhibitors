import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { api, KINDS, type Kind } from "../api";
import { cleanPrice, cleanQty, Field, formStyles, Radio, UnitChooser } from "../components/CanteenFields";
import { Button, Row, Section } from "../components/ui";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, space } from "../theme";

/** Something the canteen keeps: what kind it is, what it's counted in, what one sells for, and what it's made from. With an item, changes or removes it. */
export default function CanteenItemScreen({ navigation, route }: ScreenProps<"CanteenItem">) {
  const t = useT();
  const { theatreId, item, raw } = route.params;
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pcs");
  const [price, setPrice] = useState(item?.price ? String(item.price) : "");
  const [kind, setKind] = useState<Kind>(item?.kind ?? "stock");
  const [madeFrom, setMadeFrom] = useState(item?.madeFrom ?? "");
  const [makes, setMakes] = useState(item?.makes ? String(item.makes) : "");
  // What it is can only move between the two kinds that are sold.
  const kinds = KINDS.filter((k) => !item || (k.key === "raw") === (item.kind === "raw"));
  const from = kind === "raw" ? undefined : raw.find((r) => r.id === madeFrom);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askRemove, setAskRemove] = useState(false);

  useLayoutEffect(() => {
    if (item) navigation.setOptions({ title: t("Change item") });
  }, [item, navigation, t]);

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
  const input = { name: name.trim(), unit, price: Number(price), kind, madeFrom: from ? madeFrom : null, makes: from ? makes : "" };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Field label={t("Item name")} value={name} onChangeText={setName} maxLength={60} placeholder="Popcorn, Tea, Samosa…" autoFocus={!item} />
        {kinds.length > 1 ? (
          <Section title={t("What is it?")}>
            {kinds.map((k) => (
              <Row key={k.key} title={t(k.title)} subtitle={k.hint} onPress={() => setKind(k.key)} chevron={false} right={<Radio on={kind === k.key} />} />
            ))}
          </Section>
        ) : null}
        <UnitChooser value={unit} onChange={setUnit} />
        {kind === "raw" ? null : (
          <Field
            label={`${t("Selling price for one")} ₹`}
            value={price}
            onChangeText={(v) => setPrice(cleanPrice(v))}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="0"
          />
        )}
        {kind !== "raw" && raw.length ? (
          <Section title={t("Made from")}>
            <Row title={t("Nothing on the list")} onPress={() => setMadeFrom("")} chevron={false} right={<Radio on={!from} />} />
            {raw.map((r) => (
              <Row key={r.id} title={r.name} subtitle={r.unit} onPress={() => setMadeFrom(r.id)} chevron={false} right={<Radio on={from?.id === r.id} />} />
            ))}
          </Section>
        ) : null}
        {from ? (
          <Field
            label={`${t("How many are made from one")} (${from.name}, ${from.unit})`}
            value={makes}
            onChangeText={(v) => setMakes(cleanQty(v))}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="8.5"
          />
        ) : null}

        <View style={formStyles.actions}>
          {error ? <Text style={[formStyles.hint, { color: colors.danger }]}>{error}</Text> : null}
          <Button
            title={item ? t("Save changes") : t("Add item")}
            onPress={() => run(() => (item ? api.editCanteenItem(theatreId, item.id, input) : api.addCanteenItem(theatreId, input)))}
            loading={busy && !askRemove}
            disabled={!name.trim() || (!!from && !Number(makes)) || busy}
          />
          {item && !askRemove ? <Button title={t("Remove this item")} variant="plain" onPress={() => setAskRemove(true)} disabled={busy} /> : null}
          {item && askRemove ? (
            <>
              <Text style={formStyles.hint}>It comes off the list. Days it was on still show it.</Text>
              <Button title={t("Yes, remove it")} variant="plain" onPress={() => run(() => api.removeCanteenItem(theatreId, item.id))} loading={busy} />
              <Button title={t("Keep it")} variant="plain" onPress={() => setAskRemove(false)} disabled={busy} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
