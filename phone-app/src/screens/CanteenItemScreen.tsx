import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { api } from "../api";
import { cleanRupees, Field, formStyles, UnitChooser } from "../components/CanteenFields";
import { Button } from "../components/ui";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, space } from "../theme";

/** Something the canteen keeps: its name, what it's counted in, and what one sells for. With an item, changes or removes it. */
export default function CanteenItemScreen({ navigation, route }: ScreenProps<"CanteenItem">) {
  const t = useT();
  const { theatreId, item } = route.params;
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pcs");
  const [price, setPrice] = useState(item?.price ? String(item.price) : "");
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
  const input = { name: name.trim(), unit, price: Number(price) };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Field label={t("Item name")} value={name} onChangeText={setName} maxLength={60} placeholder="Popcorn, Tea, Samosa…" autoFocus={!item} />
        <UnitChooser value={unit} onChange={setUnit} />
        <Field
          label={`${t("Selling price for one")} ₹`}
          value={price}
          onChangeText={(v) => setPrice(cleanRupees(v))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="0"
        />
        <Text style={[formStyles.hint, { marginTop: space(2), marginHorizontal: space(4), textAlign: "left" }]}>
          Sales are worked out from this: how many were sold, times the price.
        </Text>

        <View style={formStyles.actions}>
          {error ? <Text style={[formStyles.hint, { color: colors.danger }]}>{error}</Text> : null}
          <Button
            title={item ? t("Save changes") : t("Add item")}
            onPress={() => run(() => (item ? api.editCanteenItem(theatreId, item.id, input) : api.addCanteenItem(theatreId, input)))}
            loading={busy && !askRemove}
            disabled={!name.trim() || busy}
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
