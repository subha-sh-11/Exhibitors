import { useState } from "react";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { AMOUNTS, type AmountKey, type TicketLine } from "../api";
import { inr } from "../format";
import { useT } from "../i18n";
import { colors, focusRing, font, hairline, radius, shadow, space, tabular, type } from "../theme";

// What one show sold: how many tickets in each seat class, then one total each for canteen, parking
// and other income. The admin sets the ticket prices, so they're shown here but can't be changed.

/** Typed numbers stay as text, so an empty box isn't a 0. */
export type TicketCount = { item: string; price: number | null; count: string };
export type Amounts = Record<AmountKey, string>;

const MAX_COUNT = 100000;
const MAX_AMOUNT = 10000000;

export const countsOf = (tickets: TicketLine[]): TicketCount[] =>
  tickets.map((l) => ({ item: l.item, price: l.price, count: l.qty === null ? "" : String(l.qty) }));
/** Worked out in paise, so 25.50 × 3 comes to exactly 76.50. */
const amountOf = (l: TicketCount) => Math.round((l.price ?? 0) * Number(l.count || 0) * 100) / 100;
export const ticketTotal = (lines: TicketCount[]) => Math.round(lines.reduce((n, l) => n + amountOf(l), 0) * 100) / 100;

/** What has to be put right before this can be sent, or null. */
export function salesProblem(tickets: TicketCount[], amounts: Amounts, online: string): string | null {
  // Film hire is worked out from the tickets, so they can't be left out by mistake.
  if (!tickets.length) return "This theatre has no ticket prices yet. The admin sets them on the website.";
  const bare = tickets.find((l) => Number(l.count) > 0 && l.price === null);
  if (bare) return `${bare.item} has no ticket price yet. The admin sets it on the website.`;
  if (tickets.every((l) => l.count === "")) return "Enter the tickets sold. Put 0 if none were.";
  const high = tickets.find((l) => Number(l.count) > MAX_COUNT)?.item ?? AMOUNTS.find((a) => Number(amounts[a.key]) > MAX_AMOUNT)?.title;
  if (high) return `${high} looks too high. Check it.`;
  const collected = ticketTotal(tickets) + AMOUNTS.reduce((n, a) => n + Number(amounts[a.key]), 0);
  return Number(online) > collected ? "Paid online can't be more than the show collected." : null;
}

export function TicketsSection({
  title,
  lines,
  locked,
  onChange,
}: {
  title: string;
  lines: TicketCount[];
  locked: boolean;
  onChange: (lines: TicketCount[]) => void;
}) {
  const t = useT();
  return (
    <Group title={title} total={ticketTotal(lines)} label={t("Sold")}>
      {lines.map((l, i) => (
        <Field
          key={l.item}
          first={i === 0}
          name={l.item}
          note={l.price === null ? "No price yet" : `${inr(l.price)}${amountOf(l) ? ` · ${inr(amountOf(l))}` : ""}`}
          warn={l.price === null}
          label={`${l.item}, ${t("Sold")}`}
          value={l.count}
          locked={locked}
          onChange={(count) => onChange(lines.map((x, j) => (j === i ? { ...x, count } : x)))}
        />
      ))}
      {lines.length ? null : <Text style={[type.sub, { padding: space(4) }]}>No seat classes here yet.</Text>}
    </Group>
  );
}

export function AmountsSection({ amounts, locked, onChange }: { amounts: Amounts; locked: boolean; onChange: (amounts: Amounts) => void }) {
  const t = useT();
  return (
    <Group title={t("Other collections")} total={AMOUNTS.reduce((n, a) => n + Number(amounts[a.key]), 0)} label={`${t("Total")} ₹`}>
      {AMOUNTS.map((a, i) => (
        <Field
          key={a.key}
          first={i === 0}
          name={t(a.title)}
          label={`${t(a.title)}, ${t("Total")} ₹`}
          value={amounts[a.key]}
          locked={locked}
          wide
          onChange={(v) => onChange({ ...amounts, [a.key]: v })}
        />
      ))}
    </Group>
  );
}

/** How much of everything the show collected was paid online. What's left is the cash. */
export function OnlineSection({ online, collected, locked, onChange }: { online: string; collected: number; locked: boolean; onChange: (online: string) => void }) {
  const t = useT();
  return (
    <Group title={t("Paid online")} total={Number(online)} label={`${t("Total")} ₹`}>
      <Field
        first
        name={t("Paid online")}
        note={`${t("Cash")} ${inr(Math.round((collected - Number(online)) * 100) / 100)}`}
        warn={Number(online) > collected}
        label={`${t("Paid online")}, ${t("Total")} ₹`}
        value={online}
        locked={locked}
        wide
        onChange={onChange}
      />
    </Group>
  );
}

function Group({ title, total, label, children }: { title: string; total: number; label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.title, tabular]}>{inr(total)}</Text>
      </View>
      <View style={styles.group}>
        <Text style={styles.colLabel}>{label}</Text>
        {children}
      </View>
    </View>
  );
}

/** One name with a box for a whole number. */
function Field(props: {
  first: boolean;
  name: string;
  note?: string;
  warn?: boolean;
  /** What a screen reader says for the box. */
  label: string;
  value: string;
  locked: boolean;
  wide?: boolean;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.row, !props.first && styles.line]}>
      <View style={{ flex: 1 }}>
        <Text style={type.strong}>{props.name}</Text>
        {props.note ? <Text style={[type.caption, tabular, props.warn && { color: colors.danger }]}>{props.note}</Text> : null}
      </View>
      {props.locked ? (
        <Text style={[type.body, tabular]}>{Number(props.value || 0).toLocaleString("en-IN")}</Text>
      ) : (
        <TextInput
          value={props.value}
          onChangeText={(v) => props.onChange(v.replace(/\D/g, "").slice(0, 8))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="0"
          placeholderTextColor={colors.faint}
          accessibilityLabel={props.label}
          selectTextOnFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, tabular, { width: props.wide ? 132 : 92 }, focused && focusRing]}
        />
      )}
    </View>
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
  colLabel: { ...type.caption, textAlign: "right", paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(0.5) },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 60, paddingVertical: space(2), paddingHorizontal: space(4) },
  line: { borderTopWidth: hairline, borderTopColor: colors.separator },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space(3),
    textAlign: "right",
    fontFamily: font,
    fontSize: 16,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
});
