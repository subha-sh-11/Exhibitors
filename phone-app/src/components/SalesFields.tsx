import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { AMOUNTS, ONLINE, VEHICLES, type AmountKey, type OnlineKey, type ParkingRates, type TicketLine, type VehicleKey } from "../api";
import { inr, typedRupees } from "../format";
import { useT } from "../i18n";
import { blockHead, blockHeadText, colors, focusRing, font, hairline, radius, shadow, space, tabular, type } from "../theme";

// What one show sold: how many tickets in each seat class, then one total each for canteen, parking
// and other income. The admin sets the ticket prices, so they're shown here but can't be changed.

type Icon = keyof typeof Ionicons.glyphMap;
/** A picture beside each box, so the right one can be found without reading. */
const AMOUNT_ICONS: Record<AmountKey, Icon> = { canteen: "fast-food-outline", parking: "car-outline", other: "cash-outline" };

const ONLINE_ICONS: Record<OnlineKey, Icon> = { edc: "card-outline", viben: "phone-portrait-outline", zomato: "restaurant-outline", other: "globe-outline" };

/** From the other icon set: Ionicons has no auto or motorbike. */
type VehicleIcon = keyof typeof MaterialCommunityIcons.glyphMap;
const VEHICLE_ICONS: Record<VehicleKey, VehicleIcon> = { car: "car", auto: "rickshaw", bike: "motorbike", cycle: "bicycle" };

/** Typed numbers stay as text, so an empty box isn't a 0. */
export type TicketCount = { item: string; price: number | null; count: string };
export type Amounts = Record<AmountKey, string>;
export type OnlineAmounts = Record<OnlineKey, string>;
export type Parked = Record<VehicleKey, string>;
export const parkedTotal = (parked: Parked, rates: ParkingRates) => VEHICLES.reduce((n, v) => n + Number(parked[v.key]) * rates[v.key], 0);
export const onlineTotal = (online: OnlineAmounts) => ONLINE.reduce((n, o) => n + Number(online[o.key]), 0);

const MAX_COUNT = 100000;
const MAX_AMOUNT = 10000000;

export const countsOf = (tickets: TicketLine[]): TicketCount[] =>
  tickets.map((l) => ({ item: l.item, price: l.price, count: l.qty === null ? "" : String(l.qty) }));
/** Worked out in paise, so 25.50 × 3 comes to exactly 76.50. */
const amountOf = (l: TicketCount) => Math.round((l.price ?? 0) * Number(l.count || 0) * 100) / 100;
export const ticketTotal = (lines: TicketCount[]) => Math.round(lines.reduce((n, l) => n + amountOf(l), 0) * 100) / 100;

/** What has to be put right before this can be sent, or null. */
export function salesProblem(tickets: TicketCount[], amounts: Amounts, online: OnlineAmounts): string | null {
  // Film hire is worked out from the tickets, so they can't be left out by mistake.
  if (!tickets.length) return "This theatre has no ticket prices yet. The admin sets them on the website.";
  const bare = tickets.find((l) => Number(l.count) > 0 && l.price === null);
  if (bare) return `${bare.item} has no ticket price yet. The admin sets it on the website.`;
  if (tickets.every((l) => l.count === "")) return "Enter the tickets sold. Put 0 if none were.";
  const high = tickets.find((l) => Number(l.count) > MAX_COUNT)?.item ?? AMOUNTS.find((a) => Number(amounts[a.key]) > MAX_AMOUNT)?.title;
  if (high) return `${high} looks too high. Check it.`;
  const collected = ticketTotal(tickets) + AMOUNTS.reduce((n, a) => n + Number(amounts[a.key]), 0);
  return onlineTotal(online) > collected ? "Paid online can't be more than the show collected." : null;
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
          icon="ticket-outline"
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

/** How many of each vehicle parked. The admin sets the rates, so the amount works itself out. */
export function ParkingSection({ parked, rates, total, locked, onChange }: { parked: Parked; rates: ParkingRates; total: number; locked: boolean; onChange: (parked: Parked) => void }) {
  const t = useT();
  const oneTotal = total > 0 && VEHICLES.every((v) => parked[v.key] === "");
  return (
    <Group title={t("Parking")} total={total} label={t("How many parked")}>
      {VEHICLES.map((v, i) => (
        <Field
          key={v.key}
          first={i === 0}
          vehicle={VEHICLE_ICONS[v.key]}
          name={t(v.title)}
          note={`${inr(rates[v.key])}${Number(parked[v.key]) ? ` · ${inr(Number(parked[v.key]) * rates[v.key])}` : ""}`}
          label={`${t(v.title)}, ${t("How many parked")}`}
          value={parked[v.key]}
          locked={locked}
          onChange={(n) => onChange({ ...parked, [v.key]: n })}
        />
      ))}
      {oneTotal ? <Text style={[type.caption, { padding: space(4), paddingTop: space(1) }]}>Entered as one total. Type the vehicles to replace it.</Text> : null}
    </Group>
  );
}

const TOTALS = AMOUNTS.filter((a) => a.key !== "parking");

/** What the canteen and anything else collected. Parking has its own section. */
export function AmountsSection({ amounts, locked, onChange }: { amounts: Amounts; locked: boolean; onChange: (amounts: Amounts) => void }) {
  const t = useT();
  return (
    <Group title={t("Other collections")} total={TOTALS.reduce((n, a) => n + Number(amounts[a.key]), 0)} label={`${t("Total")} ₹`}>
      {TOTALS.map((a, i) => (
        <Field
          key={a.key}
          first={i === 0}
          icon={AMOUNT_ICONS[a.key]}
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

/** How much of everything the show collected was paid online, by where it came in. What's left is the cash. */
export function OnlineSection({
  online,
  collected,
  locked,
  onChange,
}: {
  online: OnlineAmounts;
  collected: number;
  locked: boolean;
  onChange: (online: OnlineAmounts) => void;
}) {
  const t = useT();
  const total = onlineTotal(online);
  return (
    <Group title={t("Paid online")} total={total} label={`${t("Total")} ₹`}>
      {ONLINE.map((o, i) => (
        <Field
          key={o.key}
          first={i === 0}
          icon={ONLINE_ICONS[o.key]}
          name={t(o.title)}
          label={`${t(o.title)}, ${t("Total")} ₹`}
          value={online[o.key]}
          locked={locked}
          wide
          onChange={(v) => onChange({ ...online, [o.key]: v })}
        />
      ))}
      <View style={[styles.row, styles.line, { minHeight: 48, justifyContent: "space-between" }]}>
        <Text style={type.strong}>{t("Cash")}</Text>
        <Text style={[type.strong, tabular, total > collected && { color: colors.danger }]}>{inr(Math.round((collected - total) * 100) / 100)}</Text>
      </View>
    </Group>
  );
}

function Group({ title, total, label, children }: { title: string; total: number; label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={blockHead}>
        <Text style={blockHeadText}>{title}</Text>
        <Text style={[blockHeadText, tabular]}>{inr(total)}</Text>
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
  icon?: Icon;
  vehicle?: VehicleIcon;
  name: string;
  note?: string;
  warn?: boolean;
  /** What a screen reader says for the box. */
  label: string;
  value: string;
  locked: boolean;
  /** For an amount: a wider box, with Indian commas as it's typed. */
  wide?: boolean;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.row, !props.first && styles.line]}>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {props.vehicle ? <MaterialCommunityIcons name={props.vehicle} size={24} color={colors.accentText} /> : <Ionicons name={props.icon} size={20} color={colors.accentText} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.strong}>{props.name}</Text>
        {props.note ? <Text style={[type.caption, tabular, props.warn && { color: colors.danger }]}>{props.note}</Text> : null}
      </View>
      {props.locked ? (
        <Text style={[styles.lockedValue, tabular]}>{Number(props.value || 0).toLocaleString("en-IN")}</Text>
      ) : (
        <TextInput
          value={props.wide ? typedRupees(props.value) : props.value}
          onChangeText={(v) => props.onChange(v.replace(/\D/g, "").slice(0, 8))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="0"
          placeholderTextColor={colors.faint}
          accessibilityLabel={props.label}
          selectTextOnFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, tabular, { width: props.wide ? 150 : 100 }, focused && focusRing]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginHorizontal: space(4), marginTop: space(5) },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
    ...shadow,
  },
  colLabel: { ...type.caption, textAlign: "right", paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(0.5) },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  lockedValue: { ...type.strong, fontSize: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 64, paddingVertical: space(2), paddingHorizontal: space(4) },
  line: { borderTopWidth: hairline, borderTopColor: colors.separator },
  input: {
    height: 52,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldFill,
    paddingHorizontal: space(3),
    textAlign: "right",
    fontFamily: font,
    fontSize: 20,
    fontWeight: "600",
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
});
