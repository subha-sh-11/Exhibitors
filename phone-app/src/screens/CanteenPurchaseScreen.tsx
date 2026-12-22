import { Ionicons } from "@expo/vector-icons";
import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { api, type PurchaseInput } from "../api";
import { cleanQty, cleanRupees, Field, formStyles, UnitChooser } from "../components/CanteenFields";
import { Button, Row, Section } from "../components/ui";
import { fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, space, type } from "../theme";

const NEW = "new";

/** Something the canteen bought: which item, how many, what was paid, and a description. With a purchase, changes or removes it. */
export default function CanteenPurchaseScreen({ navigation, route }: ScreenProps<"CanteenPurchase">) {
  const t = useT();
  const { theatreId, date, items, purchase } = route.params;
  const [itemId, setItemId] = useState(purchase?.itemId ?? (items.length === 1 ? items[0].id : items.length ? "" : NEW));
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("pcs");
  const [newPrice, setNewPrice] = useState("");
  const [many, setMany] = useState(purchase ? String(purchase.qty) : "");
  const [amount, setAmount] = useState(purchase ? String(purchase.amount) : "");
  const [note, setNote] = useState(purchase?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askRemove, setAskRemove] = useState(false);

  useLayoutEffect(() => {
    if (purchase) navigation.setOptions({ title: t("Change purchase") });
  }, [purchase, navigation, t]);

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

  const unit = itemId === NEW ? newUnit : (items.find((i) => i.id === itemId)?.unit ?? "");
  const rate = Number(many) && Number(amount) ? Math.round((Number(amount) / Number(many)) * 100) / 100 : 0;
  const input: PurchaseInput = {
    date,
    ...(itemId === NEW ? { newItem: { name: newName.trim(), unit: newUnit, price: Number(newPrice) } } : { itemId }),
    qty: many,
    amount: Number(amount),
    note: note.trim(),
  };
  const missing = !itemId
    ? "Choose the item."
    : itemId === NEW && !newName.trim()
      ? "Type the new item's name."
      : !Number(many)
        ? "Type how many were bought."
        : !Number(amount)
          ? "Type what was paid."
          : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Text style={[type.sub, { marginHorizontal: space(4), marginTop: space(4) }]}>{longDate(fromDay(date))}</Text>

        <Section title={t("What was bought?")}>
          {items.map((i) => (
            <Row
              key={i.id}
              title={i.name}
              subtitle={i.unit}
              onPress={() => setItemId(i.id)}
              chevron={false}
              right={<Radio on={itemId === i.id} />}
            />
          ))}
          <Row title={t("A new item")} subtitle="Not on the list yet" onPress={() => setItemId(NEW)} chevron={false} right={<Radio on={itemId === NEW} />} />
        </Section>

        {itemId === NEW ? (
          <>
            <Field label={t("Item name")} value={newName} onChangeText={setNewName} maxLength={60} placeholder="Popcorn, Tea, Samosa…" />
            <UnitChooser value={newUnit} onChange={setNewUnit} />
            <Field
              label={`${t("Selling price for one")} ₹`}
              value={newPrice}
              onChangeText={(v) => setNewPrice(cleanRupees(v))}
              keyboardType="number-pad"
              inputMode="numeric"
              placeholder="0"
            />
          </>
        ) : null}

        <Field
          label={unit ? `${t("How many")} (${unit})` : t("How many")}
          value={many}
          onChangeText={(v) => setMany(cleanQty(v))}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder="0"
        />
        <Field
          label={`${t("Price paid for all")} ₹`}
          value={amount}
          onChangeText={(v) => setAmount(cleanRupees(v))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="0"
        />
        {rate ? <Text style={[type.caption, { marginHorizontal: space(4), marginTop: space(1.5) }]}>{inr(rate)} for one</Text> : null}
        <Field
          label={`${t("Description")} (optional)`}
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder="Shop name, bill number, or anything else"
        />

        <View style={formStyles.actions}>
          {missing ? <Text style={formStyles.hint}>{missing}</Text> : null}
          {error ? <Text style={[formStyles.hint, { color: colors.danger }]}>{error}</Text> : null}
          <Button
            title={purchase ? t("Save changes") : t("Add purchase")}
            onPress={() => run(() => (purchase ? api.editPurchase(theatreId, purchase.id, input) : api.addPurchase(theatreId, input)))}
            loading={busy && !askRemove}
            disabled={!!missing || busy}
          />
          {purchase && !askRemove ? <Button title={t("Remove this")} variant="plain" onPress={() => setAskRemove(true)} disabled={busy} /> : null}
          {purchase && askRemove ? (
            <>
              <Text style={formStyles.hint}>This takes the purchase off the canteen book, and its stock with it.</Text>
              <Button title={t("Yes, remove it")} variant="plain" onPress={() => run(() => api.removePurchase(theatreId, purchase.id))} loading={busy} />
              <Button title={t("Keep it")} variant="plain" onPress={() => setAskRemove(false)} disabled={busy} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Radio = ({ on }: { on: boolean }) => <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? colors.accent : colors.lineStrong} />;
