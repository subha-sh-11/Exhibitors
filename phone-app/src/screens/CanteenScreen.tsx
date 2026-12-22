import { Ionicons } from "@expo/vector-icons";
import type { NavigationAction } from "@react-navigation/native";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, type CanteenItem, type StockInput } from "../api";
import { Banner, CashLine, IconTile, Total } from "../components/bits";
import { cleanQty, qty } from "../components/CanteenFields";
import { DaySwitch } from "../components/DaySwitch";
import { Button, ErrorState, Loading, Row, Section } from "../components/ui";
import { inr, time } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, focusRing, font, hairline, radius, shadow, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

// One day of the theatre's canteen book. It's kept apart from the shows and the cash book.
//
// Each item has five boxes: what was there in the morning, what was bought, sold and wasted, and what's left.
// The morning comes from yesterday's closing and what was bought from the purchases, so most days only sold and
// wasted need typing. Closing works itself out; it's typed only when the count is different.

type Fields = Omit<StockInput, "itemId">;

const round2 = (n: number) => Math.round(n * 100) / 100;
const asText = (n: number) => String(round2(n));
const num = (s: string) => Number(s || 0);

const fieldsOf = (i: CanteenItem): Fields => ({
  opening: asText(i.opening),
  sold: i.sold ? asText(i.sold) : "",
  wasted: i.wasted ? asText(i.wasted) : "",
  closing: i.counted === null ? "" : asText(i.counted),
});

export default function CanteenScreen({ navigation, route }: ScreenProps<"Canteen">) {
  const t = useT();
  const { theatreId } = route.params;
  const [date, setDate] = useState(route.params.date);
  const { data, error, refreshing, reload, refresh } = useLoad(() => api.canteen(theatreId, date), `canteen|${theatreId}|${date}`);
  // Only what was changed here and not saved yet, for the day it was changed on.
  const [edits, setEdits] = useState<{ date: string; values: Record<string, Fields> }>({ date, values: {} });
  const values = edits.date === date ? edits.values : {};
  const dirty = Object.keys(values).length > 0;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [leaving, setLeaving] = useState<NavigationAction | null>(null);
  const going = useRef(false);
  const [today, setToday] = useState<string | null>(null);
  if (data && data.today !== today) setToday(data.today);

  // Going back with numbers not saved asks first.
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e) => {
        if (!dirty || going.current) return;
        e.preventDefault();
        setLeaving(e.data.action);
      }),
    [navigation, dirty]
  );

  const changeDay = (day: string) => {
    if (dirty) return setMessage({ tone: "danger", text: "Save this day first, or it will be lost." });
    setMessage(null);
    setDate(day);
  };
  const days = today ? <DaySwitch date={date} today={today} onChange={changeDay} /> : null;

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {days}
        {error ? <ErrorState message={error} onRetry={reload} /> : <Loading />}
      </View>
    );
  }

  const fieldsFor = (i: CanteenItem) => values[i.id] ?? fieldsOf(i);
  const change = (i: CanteenItem, fields: Fields) => {
    setMessage(null);
    setEdits({ date, values: { ...values, [i.id]: fields } });
  };
  const locked = !data.canChange;
  const items = data.items;
  const listed = items.filter((i) => !i.removed).map(({ id, name, unit, price }) => ({ id, name, unit, price }));
  const sales = round2(items.reduce((n, i) => n + num(fieldsFor(i).sold) * i.price, 0));

  /** Whether it saved. */
  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      await api.saveCanteen(theatreId, date, items.map((i) => ({ itemId: i.id, ...fieldsFor(i) })));
      await refresh();
      // The button says Saved.
      setEdits({ date, values: {} });
      return true;
    } catch (e) {
      setMessage({ tone: "danger", text: e instanceof Error ? e.message : "Could not save. Try again." });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const leave = (action: NavigationAction) => {
    going.current = true;
    navigation.dispatch(action);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space(8) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={dirty ? () => {} : reload} tintColor={colors.muted} />}
      >
        <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}>
          <Text style={type.eyebrow}>{data.theatre.name}</Text>
        </View>
        {days}

        <Section>
          <Total>
            <CashLine label={t("Bought")} value={inr(data.totals.bought)} />
            <CashLine label={t("Sales")} value={inr(sales)} strong />
            <Text style={type.caption}>
              {data.saved ? t("Saved by {name} at {time}", { name: data.saved.by, time: time(data.saved.at) }) : t("Not saved yet")}
            </Text>
          </Total>
        </Section>

        {locked ? <Banner tone="neutral" title={t("Only the admin can change this day")} body="It's too far back. Ask the admin if something is wrong." /> : null}

        <Section title={t("Purchases")} footer={data.purchases.length ? undefined : "Add what the canteen bought today: what it was, how many, and what you paid."}>
          {data.purchases.map((p) => (
            <Row
              key={p.id}
              title={p.item}
              subtitle={[`${qty(p.qty)} ${p.unit}`, p.note, `by ${p.enteredBy}`].filter(Boolean).join(" · ")}
              right={<Text style={[type.strong, tabular]}>{inr(p.amount)}</Text>}
              onPress={p.canChange ? () => navigation.navigate("CanteenPurchase", { theatreId, date, items: listed, purchase: p }) : undefined}
            />
          ))}
          {data.purchases.length || !locked ? null : <Row title={<Text style={type.sub}>{t("Nothing bought.")}</Text>} />}
          {locked ? null : (
            <Row left={<IconTile name="add" />} title={t("Add a purchase")} onPress={() => navigation.navigate("CanteenPurchase", { theatreId, date, items: listed })} />
          )}
        </Section>

        <View style={styles.titleRow}>
          <Text style={styles.title}>{t("Stock")}</Text>
          <Text style={type.caption}>{items.length ? `${items.length} ${items.length === 1 ? "item" : "items"}` : ""}</Text>
        </View>
        {items.length && !locked ? (
          <Text style={styles.help}>Opening is yesterday&apos;s closing. Bought comes from the purchases. Type what was sold and wasted. Closing works itself out: type it only if your count is different.</Text>
        ) : null}
        {items.map((i) => (
          <ItemCard
            key={i.id}
            item={i}
            fields={fieldsFor(i)}
            locked={locked || i.removed}
            onChange={(f) => change(i, f)}
            onEdit={locked || i.removed ? undefined : () => navigation.navigate("CanteenItem", { theatreId, item: { id: i.id, name: i.name, unit: i.unit, price: i.price } })}
          />
        ))}
        {items.length ? null : <Banner tone="neutral" title={t("No items yet")} body="Add the things the canteen sells, such as popcorn, tea and cool drinks." />}
        {locked ? null : (
          <Section>
            <Row left={<IconTile name="add" />} title={t("Add an item")} onPress={() => navigation.navigate("CanteenItem", { theatreId })} />
          </Section>
        )}
      </ScrollView>

      {locked || !items.length ? null : (
        <View style={styles.bar}>
          {leaving ? (
            <>
              <Text style={styles.barText}>{t("You haven't saved the canteen.")}</Text>
              {message?.tone === "danger" ? <Text style={[styles.barText, { color: colors.danger }]}>{message.text}</Text> : null}
              <Button title={t("Save and go back")} onPress={() => void save().then((ok) => ok && leave(leaving))} loading={busy} />
              <Button title={t("Leave without saving")} variant="plain" onPress={() => leave(leaving)} disabled={busy} />
              <Button title={t("Stay here")} variant="plain" onPress={() => setLeaving(null)} disabled={busy} />
            </>
          ) : (
            <>
              {message ? <Text style={[styles.barText, { color: message.tone === "danger" ? colors.danger : colors.success }]}>{message.text}</Text> : null}
              <Button title={dirty || !data.saved ? t("Save canteen") : t("Saved")} onPress={save} loading={busy} disabled={busy || (!dirty && !!data.saved)} />
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const BOXES = [
  ["opening", "Opening"],
  ["bought", "Bought"],
  ["sold", "Sold"],
  ["wasted", "Wasted"],
  ["closing", "Closing"],
] as const;

/** One item's day: five boxes in a row. Bought can't be typed: it's what the purchases add up to. */
function ItemCard({ item, fields, locked, onChange, onEdit }: { item: CanteenItem; fields: Fields; locked: boolean; onChange: (f: Fields) => void; onEdit?: () => void }) {
  const t = useT();
  const expected = round2(num(fields.opening) + item.bought - num(fields.sold) - num(fields.wasted));
  const counted = fields.closing === "" ? null : num(fields.closing);
  const difference = counted === null ? 0 : round2(counted - expected);
  const note =
    expected < 0
      ? "More sold and wasted than there was. If some was bought, add the purchase."
      : difference
        ? `${difference < 0 ? `${qty(-difference)} missing` : `${qty(difference)} extra`} · should be ${qty(expected)}`
        : null;

  return (
    <View style={styles.card}>
      <Pressable onPress={onEdit} disabled={!onEdit} style={styles.head} accessibilityRole={onEdit ? "button" : undefined}>
        <View style={{ flex: 1 }}>
          <Text style={type.strong}>
            {item.name}
            {item.removed ? <Text style={type.sub}> (removed)</Text> : null}
          </Text>
          <Text style={type.caption}>{[item.unit, item.price ? `${inr(item.price)} each` : null].filter(Boolean).join(" · ")}</Text>
        </View>
        {onEdit ? <Ionicons name="create-outline" size={18} color={colors.faint} /> : null}
      </Pressable>
      <View style={styles.boxes}>
        {BOXES.map(([key, label]) => (
          <Box
            key={key}
            label={t(label)}
            value={key === "bought" ? qty(item.bought) : fields[key]}
            placeholder={key === "closing" ? qty(Math.max(0, expected)) : "0"}
            fixed={key === "bought" || locked}
            strong={key === "closing"}
            onChange={key === "bought" ? undefined : (v) => onChange({ ...fields, [key]: v })}
          />
        ))}
      </View>
      {note ? <Text style={[type.caption, styles.note, { color: expected < 0 || difference < 0 ? colors.danger : colors.success }]}>{note}</Text> : null}
    </View>
  );
}

function Box(props: { label: string; value: string; placeholder: string; fixed: boolean; strong?: boolean; onChange?: (v: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.boxLabel} numberOfLines={1}>
        {props.label}
      </Text>
      {props.fixed || !props.onChange ? (
        <View style={[styles.box, styles.fixed]}>
          <Text style={[styles.boxText, tabular, !props.value && { color: colors.faint }]} numberOfLines={1}>
            {props.value || props.placeholder}
          </Text>
        </View>
      ) : (
        <TextInput
          value={props.value}
          onChangeText={(v) => props.onChange?.(cleanQty(v))}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder={props.placeholder}
          placeholderTextColor={colors.faint}
          accessibilityLabel={props.label}
          selectTextOnFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.box, styles.boxText, tabular, props.strong && { fontWeight: "700" }, focused && focusRing]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginHorizontal: space(4), marginTop: space(6) },
  title: { ...type.title, fontSize: 15 },
  help: { ...type.sub, marginHorizontal: space(4), marginTop: space(1.5), lineHeight: 19 },
  card: {
    marginHorizontal: space(4),
    marginTop: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: space(3),
    ...shadow,
  },
  head: { flexDirection: "row", alignItems: "center", gap: space(2), marginBottom: space(2.5) },
  boxes: { flexDirection: "row", gap: space(1.5) },
  boxLabel: { ...type.caption, fontSize: 11, textAlign: "center", marginBottom: space(1) },
  box: {
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    justifyContent: "center",
    paddingHorizontal: space(1),
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", minWidth: 0, width: "100%" } as object) : {}),
  },
  fixed: { backgroundColor: colors.surface2, borderColor: colors.separator },
  boxText: { fontFamily: font, fontSize: 16, color: colors.ink, textAlign: "center" },
  note: { marginTop: space(2) },
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
    paddingHorizontal: space(4),
    paddingTop: space(3),
    paddingBottom: space(4),
    gap: space(2),
  },
  barText: { ...type.sub, textAlign: "center" },
});
