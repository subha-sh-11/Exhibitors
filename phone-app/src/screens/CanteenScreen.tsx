import { Ionicons } from "@expo/vector-icons";
import type { NavigationAction } from "@react-navigation/native";
import { useEffect, useRef, useState, type ReactNode, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, KINDS, type CanteenItem, type StockInput } from "../api";
import { Banner, CashLine, IconTile, Total } from "../components/bits";
import { cleanQty, qty } from "../components/CanteenFields";
import { DaySwitch } from "../components/DaySwitch";
import { Button, ErrorState, Loading, Row, Section } from "../components/ui";
import { inr, time } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { blockHead, blockHeadText, colors, focusRing, font, hairline, radius, shadow, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

// One day of the theatre's canteen book. It's kept apart from the shows and the cash book.
//
// It goes the way the canteen's own Excel workbook does, one sheet at a time: what was received, what was sold,
// then what's left. Each step has one box for each item. What's left works itself out from the other two and
// yesterday's closing, so the last step is for checking: it's typed only when the count is different.

const STEPS = [
  { key: "received", title: "Received", help: "Type what came into the canteen today. Leave it empty if nothing came." },
  { key: "sold", title: "Sold", help: "Type how many of each were sold today." },
  { key: "left", title: "Left", help: "Count what's left. Change a number only if your count is different." },
] as const;
type Step = (typeof STEPS)[number]["key"];

type Fields = Omit<StockInput, "itemId">;

const round2 = (n: number) => Math.round(n * 100) / 100;
const asText = (n: number) => String(round2(n));
const num = (s: string) => Number(s || 0);

const fieldsOf = (i: CanteenItem): Fields => ({
  opening: asText(i.opening),
  received: i.bought && !i.purchased ? asText(i.bought) : "",
  sold: i.sold ? asText(i.sold) : "",
  wasted: i.wasted && i.kind !== "fresh" ? asText(i.wasted) : "",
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
  const [step, setStep] = useState<Step>("received");
  const at = STEPS.findIndex((x) => x.key === step);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const goTo = (next: Step) => {
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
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
    goTo("received");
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
  const listed = items.filter((i) => !i.removed).map(({ id, name, unit, price, kind, madeFrom, makes }) => ({ id, name, unit, price, kind, madeFrom, makes }));
  const raw = listed.filter((i) => i.kind === "raw");
  const sales = round2(items.reduce((n, i) => n + num(fieldsFor(i).sold) * i.price, 0));

  const perHead = data.totals.audience ? round2(sales / data.totals.audience) : null;
  /** Raw material that went into what's typed as sold. A day that can't be changed keeps what it had. */
  const usedOf = (rawItem: CanteenItem) =>
    locked ? rawItem.used : items.reduce((n, i) => (i.madeFrom === rawItem.id && i.makes ? n + num(fieldsFor(i).sold) / i.makes : n), 0);
  const input = (i: CanteenItem): StockInput => {
    const f = fieldsFor(i);
    // An opening that's still yesterday's closing goes empty, so it follows if yesterday is corrected.
    return { itemId: i.id, ...f, opening: f.opening === asText(i.carried) ? "" : f.opening };
  };

  async function addUsual() {
    setBusy(true);
    setMessage(null);
    try {
      await api.addStandardItems(theatreId);
      await refresh();
    } catch (e) {
      setMessage({ tone: "danger", text: e instanceof Error ? e.message : "Could not save. Try again." });
    } finally {
      setBusy(false);
    }
  }

  /** Whether it saved. */
  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      await api.saveCanteen(theatreId, date, items.filter((i) => !i.removed || i.saved).map(input));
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
        ref={scroll}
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
            <CashLine label={t("Sales")} value={inr(sales)} strong />
            {perHead === null ? null : (
              <CashLine label={`${t("Spent by each person")} (${t("{n} people", { n: data.totals.audience.toLocaleString("en-IN") })})`} value={inr(perHead)} />
            )}
            {data.totals.bought ? <CashLine label={t("Bought")} value={inr(data.totals.bought)} /> : null}
            <Text style={type.caption}>
              {data.saved ? t("Saved by {name} at {time}", { name: data.saved.by, time: time(data.saved.at) }) : t("Not saved yet")}
            </Text>
          </Total>
        </Section>

        {locked ? <Banner tone="neutral" title={t("Only the admin can change this day")} body="It's too far back. Ask the admin if something is wrong." /> : null}

        {items.length ? (
          <View style={styles.steps} accessibilityRole="tablist">
            {STEPS.map((x, n) => (
              <Pressable
                key={x.key}
                onPress={() => goTo(x.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: x.key === step }}
                accessibilityLabel={`${n + 1}. ${t(x.title)}`}
                style={[styles.step, x.key === step && styles.stepOn]}
              >
                <Text style={[type.strong, { color: x.key === step ? colors.surface : colors.accentText }]} numberOfLines={1}>
                  {n + 1}. {t(x.title)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {items.length && !locked ? <Text style={styles.help}>{t(STEPS[at].help)}</Text> : null}
        {KINDS.map((k) => {
          const lines = items.filter((i) => i.kind === k.key);
          // Raw material isn't sold itself.
          if (!lines.length || (step === "sold" && k.key === "raw")) return null;
          return (
            <View key={k.key} style={styles.group}>
              <View style={[blockHead, styles.groupHead]}>
                <Text style={blockHeadText}>{t(k.title)}</Text>
                <Text style={styles.colHead}>{t(step === "left" && k.key === "fresh" ? "Dumped" : STEPS[at].title)}</Text>
              </View>
              {lines.map((i) => (
                <ItemLine
                  key={i.id}
                  step={step}
                  item={i}
                  fields={fieldsFor(i)}
                  used={i.kind === "raw" ? usedOf(i) : 0}
                  locked={locked || i.removed}
                  onChange={(f) => change(i, f)}
                  onEdit={locked || i.removed ? undefined : () => navigation.navigate("CanteenItem", { theatreId, raw, item: listed.find((l) => l.id === i.id) })}
                />
              ))}
            </View>
          );
        })}
        {items.length ? null : <Banner tone="neutral" title={t("No items yet")} body="Start with the usual list: popcorn, Coke, water, puffs and the raw material they use. You can change any of it after." />}
        {items.length || locked ? null : (
          <View style={{ marginHorizontal: space(4), marginTop: space(3), gap: space(2) }}>
            <Button title={t("Add the usual list")} onPress={addUsual} loading={busy} />
            {message?.tone === "danger" ? <Text style={[styles.barText, { color: colors.danger }]}>{message.text}</Text> : null}
          </View>
        )}
        {locked || (items.length && step !== "received") ? null : (
          <Section>
            <Row left={<IconTile name="add" />} title={t("Add an item")} onPress={() => navigation.navigate("CanteenItem", { theatreId, raw })} />
          </Section>
        )}

        {step !== "received" ? null : (
        <Section title={t("Purchases")} footer={data.purchases.length ? undefined : "Only when there's a bill to keep: what was bought, how many, and what you paid. It fills Received by itself."}>
          {data.purchases.map((p) => (
            <Row
              key={p.id}
              title={p.item}
              subtitle={[`${qty(p.qty)} ${p.unit}`, p.note, `by ${p.enteredBy}`].filter(Boolean).join(" · ")}
              right={<Text style={[type.strong, tabular]}>{p.amount ? inr(p.amount) : "–"}</Text>}
              onPress={p.canChange ? () => navigation.navigate("CanteenPurchase", { theatreId, date, items: listed, purchase: p }) : undefined}
            />
          ))}
          {data.purchases.length || !locked ? null : <Row title={<Text style={type.sub}>{t("Nothing bought.")}</Text>} />}
          {locked ? null : (
            <Row left={<IconTile name="add" />} title={t("Add a purchase")} onPress={() => navigation.navigate("CanteenPurchase", { theatreId, date, items: listed })} />
          )}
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
              {step === "left" ? (
                <Button title={dirty || !data.saved ? t("Save canteen") : t("Saved")} onPress={save} loading={busy} disabled={busy || (!dirty && !!data.saved)} />
              ) : (
                // Each step is kept as it's finished, so what came in the morning isn't lost by night.
                <Button
                  title={`${dirty ? t("Save and go to") : t("Next")}: ${t(STEPS[at + 1].title)}`}
                  onPress={() => (dirty ? void save().then((ok) => ok && goTo(STEPS[at + 1].key)) : goTo(STEPS[at + 1].key))}
                  loading={busy}
                />
              )}
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** One item on one step: its name, how the number comes about, and one box. Tapping the name on the last step opens the rest. */
function ItemLine({ step, item, fields, used, locked, onChange, onEdit }: { step: Step; item: CanteenItem; fields: Fields; used: number; locked: boolean; onChange: (f: Fields) => void; onEdit?: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { kind } = item;
  const opening = num(fields.opening);
  const bought = item.purchased || num(fields.received);
  const sold = num(fields.sold);
  const wasted = kind === "fresh" ? 0 : num(fields.wasted);
  const expected = round2(opening + bought - sold - used - wasted);
  const counted = kind === "fresh" || fields.closing === "" ? null : num(fields.closing);
  const difference = counted === null ? 0 : round2(counted - expected);
  const short = expected < 0;
  const note =
    step === "received"
      ? null
      : short
        ? kind === "raw"
          ? "More was used than there was. Type what came in under Received, or count what's left."
          : "More sold than there was. Type what came in under Received."
        : step === "left" && difference
          ? `${difference < 0 ? `${qty(-difference)} missing` : `${qty(difference)} extra`} · should be ${qty(expected)}`
          : null;
  const set = (change: Partial<Fields>) => onChange({ ...fields, ...change });

  // The working under the name: what there was, or the sum that gives what's left.
  const had = `${t("had")} ${qty(opening)}`;
  const working =
    step === "received"
      ? item.purchased
        ? t("From your purchases")
        : had
      : step === "sold"
        ? [item.price ? inr(item.price) : null, sold && item.price ? inr(round2(sold * item.price)) : `${qty(round2(opening + bought))} ${t("to sell")}`].filter(Boolean).join(sold && item.price ? " = " : " · ")
        : [had, bought ? `+ ${qty(bought)}` : null, sold ? `− ${qty(sold)} ${t("sold")}` : null, used ? `− ${qty(used)} ${t("used")}` : null, wasted ? `− ${qty(wasted)} ${t("wasted")}` : null].filter(Boolean).join(" ");
  const name = (
    <>
      <Text style={type.strong}>
        {item.name}
        {item.removed ? <Text style={type.sub}> (removed)</Text> : null}
        {step === "left" ? <Ionicons name={open ? "chevron-up" : "chevron-down"} size={13} color={colors.faint} /> : null}
      </Text>
      <Text style={[type.caption, tabular]}>{working}</Text>
    </>
  );

  return (
    <View style={styles.line}>
      <View style={styles.lineRow}>
        {step === "left" ? (
          <Pressable onPress={() => setOpen(!open)} style={styles.name} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${item.name}, more`}>
            {name}
          </Pressable>
        ) : (
          <View style={styles.name}>{name}</View>
        )}
        <Text style={type.caption}>{item.unit}</Text>
        {step === "received" ? (
          <Box name={`${item.name}, ${t("Received")}`} value={item.purchased ? qty(item.purchased) : fields.received} fixed={locked || !!item.purchased} onChange={(v) => set({ received: v })} />
        ) : step === "sold" ? (
          <Box name={`${item.name}, ${t("Sold")}`} value={fields.sold} fixed={locked} onChange={(v) => set({ sold: v })} />
        ) : kind === "fresh" ? (
          <Box name={`${item.name}, ${t("Dumped")}`} value={qty(Math.max(0, expected))} fixed />
        ) : (
          <Box name={`${item.name}, ${t("Left")}`} value={fields.closing} placeholder={qty(expected)} fixed={locked} strong onChange={(v) => set({ closing: v })} />
        )}
      </View>
      {note ? <Text style={[type.caption, styles.note, { color: short || difference < 0 ? colors.danger : colors.success }]}>{note}</Text> : null}
      {open && step === "left" ? (
        <View style={styles.more}>
          {kind === "fresh" ? null : (
            <View style={styles.moreRow}>
              <Labelled label={t("Opening")}>
                <Box name={`${item.name}, ${t("Opening")}`} value={fields.opening} fixed={locked} onChange={(v) => set({ opening: v })} />
              </Labelled>
              <Labelled label={t("Wasted")}>
                <Box name={`${item.name}, ${t("Wasted")}`} value={fields.wasted} fixed={locked} onChange={(v) => set({ wasted: v })} />
              </Labelled>
            </View>
          )}
          {onEdit ? <Button title={t("Change item")} variant="plain" onPress={onEdit} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <View style={{ flex: 1, gap: space(1) }}>
    <Text style={type.caption}>{label}</Text>
    <View style={{ flexDirection: "row" }}>{children}</View>
  </View>
);

function Box(props: { name: string; value: string; placeholder?: string; fixed?: boolean; strong?: boolean; onChange?: (v: string) => void }) {
  const [focused, setFocused] = useState(false);
  const { placeholder = "0" } = props;
  return props.fixed || !props.onChange ? (
    <View style={[styles.box, styles.fixed]} accessible accessibilityLabel={`${props.name}, ${props.value || placeholder}`}>
      <Text style={[styles.boxText, tabular, !props.value && { color: colors.faint }]} numberOfLines={1} adjustsFontSizeToFit>
        {props.value || placeholder}
      </Text>
    </View>
  ) : (
    <TextInput
      value={props.value}
      onChangeText={(v) => props.onChange?.(cleanQty(v))}
      keyboardType="decimal-pad"
      inputMode="decimal"
      placeholder={placeholder}
      placeholderTextColor={props.strong ? colors.muted : colors.faint}
      accessibilityLabel={props.name}
      selectTextOnFocus
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.box, styles.boxText, tabular, props.strong && { fontWeight: "700" }, focused && focusRing]}
    />
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: "row", gap: space(2), marginHorizontal: space(4), marginTop: space(5) },
  step: {
    flex: 1,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  stepOn: { backgroundColor: colors.accent },
  help: { ...type.sub, marginHorizontal: space(4), marginTop: space(3), lineHeight: 19 },
  group: {
    marginHorizontal: space(4),
    marginTop: space(4),
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
    ...shadow,
  },
  groupHead: { marginBottom: 0, borderRadius: 0, paddingHorizontal: space(3) },
  colHead: { ...type.caption, width: 104, fontWeight: "600", textAlign: "center" },
  line: { paddingHorizontal: space(3), paddingVertical: space(2), borderTopWidth: hairline, borderTopColor: colors.separator },
  lineRow: { flexDirection: "row", alignItems: "center", gap: space(2) },
  name: { flex: 1, gap: 2 },
  more: { marginTop: space(2), gap: space(1) },
  moreRow: { flexDirection: "row", gap: space(3) },
  box: {
    width: 104,
    height: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldFill,
    justifyContent: "center",
    paddingHorizontal: space(1),
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", minWidth: 0 } as object) : {}),
  },
  fixed: { backgroundColor: colors.surface2, borderColor: colors.separator },
  boxText: { fontFamily: font, fontSize: 18, color: colors.ink, textAlign: "center" },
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
