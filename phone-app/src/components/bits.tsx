import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ShowStatus, Totals, WeekFigures } from "../api";
import { count, inr, weekdayDay } from "../format";
import { useT } from "../i18n";
import { colors, poster, radius, shadow, space, tabular, type } from "../theme";

type IconName = keyof typeof Ionicons.glyphMap;

/** Small rounded tile with an icon, shown at the start of a list row. */
export function IconTile({ name, tall }: { name: IconName; tall?: boolean }) {
  return (
    <View style={[styles.tile, tall && { height: 44 }]}>
      <Ionicons name={name} size={18} color={colors.accentText} />
    </View>
  );
}

const PILLS = {
  open: { bg: colors.surface2, fg: colors.muted },
  info: { bg: colors.infoSoft, fg: colors.info },
  success: { bg: colors.successSoft, fg: colors.success },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  warn: { bg: colors.quietSoft, fg: colors.quiet },
};

/** Tinted label with a dot, as on the dashboard's tables. */
export function Pill({ tone, label }: { tone: keyof typeof PILLS; label: string }) {
  const { bg, fg } = PILLS[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const STATUS: Record<ShowStatus, { label: string; tone: keyof typeof PILLS }> = {
  OPEN: { label: "To enter", tone: "open" },
  SUBMITTED: { label: "Entered", tone: "info" },
  APPROVED: { label: "Approved", tone: "success" },
  SENT_BACK: { label: "Sent back", tone: "danger" },
  DID_NOT_RUN: { label: "Didn't run", tone: "warn" },
};

/** Pill with the word for a show's status. */
export function StatusLabel({ status, didNotRun, startsLater }: { status: ShowStatus; didNotRun?: boolean; startsLater?: boolean }) {
  const t = useT();
  if (startsLater) return <Pill tone="open" label={t("Not started")} />;
  // An approved show that didn't run still says so.
  const { label, tone } = STATUS[didNotRun && status !== "SENT_BACK" ? "DID_NOT_RUN" : status];
  return <Pill tone={tone} label={t(label)} />;
}

const TONES = {
  success: colors.success,
  danger: colors.danger,
  info: colors.info,
  neutral: colors.muted,
};

/** Full-width notice at the top of a screen: a quiet card with a small dot for the colour. */
export function Banner({ tone, title, body }: { tone: keyof typeof TONES; title: string; body?: string }) {
  return (
    <View style={[styles.banner, tone === "danger" && { borderColor: "#E6B4AF" }]}>
      <View style={[styles.bannerDot, { backgroundColor: TONES[tone] }]} />
      <View style={{ flex: 1 }}>
        <Text style={type.strong}>{title}</Text>
        {body ? <Text style={[type.sub, { marginTop: 2, lineHeight: 19 }]}>{body}</Text> : null}
      </View>
    </View>
  );
}

/** White card used for figures on a screen. */
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

/** One figure on the summary card: a small label over its amount, at the size the card gives all of them. */
function TicketFigure({ label, value, size, flex, stub }: { label: string; value: string; size: number; flex: number; stub?: boolean }) {
  return (
    <View style={{ flex }}>
      <Text style={stub ? styles.stubLabel : styles.posterLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[styles.posterValue, tabular, stub && { color: colors.ink }, { fontSize: size, lineHeight: Math.round(size * 1.25) }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

/** The tear line between the ticket and its stub: a notch on each side and a row of dashes. */
function TearLine() {
  return (
    <>
      <View style={[styles.notch, { left: -NOTCH / 2 }]} />
      <View style={[styles.notch, { right: -NOTCH / 2 }]} />
      <View style={styles.dashes}>
        {Array.from({ length: 24 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </View>
    </>
  );
}

// The card's amounts share one size: the largest at which the longest still fits its column.
const FIGURE_MAX = 24;
const FIGURE_MIN = 13;
// About how wide a bold figure is for its size: digits and ₹ at most 0.64 of it, commas and points 0.3.
const ems = (text: string) => [...text].reduce((n, c) => n + (c === "," || c === "." ? 0.3 : 0.64), 0);
const NOTCH = 22;
// Gross, nett and audience share a line. An audience is a short number, so it takes less room.
const AMOUNT_FLEX = 1.3;
const AUDIENCE_FLEX = 0.8;
const ROW_GAP = space(3);

/**
 * A day's collections on a cinema ticket, with the movies' week so far on its tear-off stub. Gross is
 * what the tickets sold for and nett is that less GST and the maintenance charge; they sit in the same columns on both, so the day
 * and the week read straight down. Canteen, parking and other go on a line under them.
 */
export function SummaryCard({
  date,
  isToday,
  totals,
  audience,
  week,
  done,
  total,
}: {
  /** The day on screen. */
  date: string;
  isToday: boolean;
  totals: Totals;
  audience: number;
  /** Left out with no movie playing, and by an older server. */
  week?: WeekFigures | null;
  done: number;
  total: number;
}) {
  const t = useT();
  const [row, setRow] = useState(0);
  const pct = total ? Math.min(1, done / total) : 0;
  const gross = totals.ticketTotal;
  const nett = Math.round(totals.ticketNett * 100) / 100;
  const amounts = [gross, nett, week?.gross, week?.nett].filter((n): n is number => n != null).map(inr);
  const widest = Math.max(...amounts.map(ems));
  // The largest size at which the widest amount fits its column, and the audience its own.
  const unit = (row - 2 * ROW_GAP) / (2 * AMOUNT_FLEX + AUDIENCE_FLEX);
  const fits = Math.min((unit * AMOUNT_FLEX) / widest, (unit * AUDIENCE_FLEX) / ems(count(audience)));
  const size = row ? Math.max(FIGURE_MIN, Math.min(FIGURE_MAX, Math.floor(fits))) : FIGURE_MAX;
  // The week running: "Week 2", or "Weeks 1, 5" when the movies are in different weeks.
  const numbers = week?.numbers ?? [];
  const running = numbers.length === 1 ? t("Week {n}", { n: numbers[0] }) : numbers.length ? t("Weeks {n}", { n: numbers.join(", ") }) : null;
  const extras = (
    [
      ["Canteen", totals.canteenTotal],
      ["Parking", totals.parkingTotal],
      ["Other", totals.otherTotal],
    ] as const
  )
    .filter(([, value]) => value)
    .map(([label, value]) => `${t(label)} ${inr(value)}`)
    .join("  ·  ");
  return (
    <View style={styles.ticket}>
      <LinearGradient {...poster} colors={poster.colors} locations={poster.locations} style={styles.ticketMain}>
        <View style={styles.bulb} pointerEvents="none" />
        <View style={styles.ticketHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.ticketTitle}>{isToday ? t("Today") : weekdayDay(date)}</Text>
            {isToday ? <Text style={styles.posterNote}>{weekdayDay(date)}</Text> : null}
          </View>
          {running ? (
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.posterLabel}>{t("Running")}</Text>
              <Text style={styles.ticketTitle}>{running}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.ticketRow} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
          <TicketFigure label={t("Gross")} value={inr(gross)} size={size} flex={AMOUNT_FLEX} />
          <TicketFigure label={t("Nett")} value={inr(nett)} size={size} flex={AMOUNT_FLEX} />
          <TicketFigure label={t("Audience")} value={count(audience)} size={size} flex={AUDIENCE_FLEX} />
        </View>
        {extras ? (
          <Text style={styles.posterNote} numberOfLines={2}>
            {extras}
          </Text>
        ) : null}
        <View style={{ gap: space(2) }}>
          <Text style={styles.posterNote}>{t("{n} of {total} shows entered", { n: done, total })}</Text>
          <View style={styles.posterTrack}>
            <View style={[styles.posterFill, { width: `${pct * 100}%` }]} />
          </View>
        </View>
      </LinearGradient>
      {week ? (
        <View style={styles.stub}>
          <TearLine />
          <View style={styles.ticketHead}>
            <Text style={[styles.ticketTitle, { color: colors.accentSoftInk, flex: 1 }]}>{isToday ? t("This week") : t("Week so far")}</Text>
            <Text style={styles.stubNote}>{t("from {date}", { date: weekdayDay(week.from) })}</Text>
          </View>
          <View style={styles.ticketRow}>
            <TicketFigure label={t("Gross")} value={inr(week.gross)} size={size} flex={AMOUNT_FLEX} stub />
            <TicketFigure label={t("Nett")} value={inr(week.nett)} size={size} flex={AMOUNT_FLEX} stub />
            {/* Under the audience, so the week's gross and nett sit under the day's. */}
            <View style={{ flex: AUDIENCE_FLEX }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** A padded block of CashLines inside a Section. */
export const Total = ({ children }: { children: ReactNode }) => <View style={styles.lines}>{children}</View>;

/** A name with its amount at the right. The one that matters most is strong. */
export function CashLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={[styles.cashLine, strong && styles.cashStrong]}>
      <Text style={strong ? type.strong : type.sub}>{label}</Text>
      <Text style={[strong ? styles.cashTotal : type.strong, tabular]}>{value}</Text>
    </View>
  );
}

/** Tickets, canteen, parking and other side by side, under a total. */
export function Split({ totals }: { totals: Pick<Totals, "ticketTotal" | "canteenTotal" | "parkingTotal" | "otherTotal"> }) {
  const t = useT();
  return (
    <View style={{ flexDirection: "row", gap: space(3) }}>
      {(
        [
          ["Tickets", totals.ticketTotal],
          ["Canteen", totals.canteenTotal],
          ["Parking", totals.parkingTotal],
          ["Other", totals.otherTotal],
        ] as const
      ).map(([label, value]) => (
        <View key={label} style={{ flex: 1 }}>
          <Text style={type.caption}>{t(label)}</Text>
          <Text style={[type.strong, tabular, { marginTop: 2 }]} numberOfLines={1} adjustsFontSizeToFit>
            {inr(value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    marginHorizontal: space(4),
    marginTop: space(4),
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: space(4),
    gap: space(3),
    ...shadow,
  },
  lines: { padding: space(4), gap: space(2.5) },
  cashLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: space(3) },
  cashStrong: { marginTop: space(0.5) },
  cashTotal: { ...type.title, color: colors.ink },
  // A soft circle in the corner, behind the running week.
  bulb: {
    position: "absolute",
    right: -50,
    top: -70,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  posterLabel: { ...type.eyebrow, color: "rgba(255,255,255,0.85)" },
  ticket: { marginHorizontal: space(4), marginTop: space(4), borderRadius: radius.lg, overflow: "hidden", ...shadow },
  ticketMain: { padding: space(4.5), gap: space(4), overflow: "hidden" },
  ticketHead: { flexDirection: "row", alignItems: "center", gap: space(3) },
  ticketTitle: { ...type.title, fontSize: 17, color: "#FFFFFF" },
  ticketRow: { flexDirection: "row", gap: ROW_GAP },
  // The tear-off stub: the week so far.
  stub: { backgroundColor: colors.accentSoft, paddingHorizontal: space(4.5), paddingTop: space(5), paddingBottom: space(4.5), gap: space(3) },
  stubLabel: { ...type.eyebrow, color: colors.accentSoftInk },
  stubNote: { ...type.caption, color: colors.accentSoftInk },
  notch: { position: "absolute", top: -NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.bg },
  dashes: { position: "absolute", top: -1, left: NOTCH, right: NOTCH, flexDirection: "row", justifyContent: "space-between" },
  dash: { width: 6, height: 2, borderRadius: 1, backgroundColor: colors.accent, opacity: 0.45 },
  posterValue: { ...type.largeTitle, fontSize: 24, color: "#FFFFFF", marginTop: space(1) },
  posterNote: { ...type.caption, color: "rgba(255,255,255,0.9)" },
  posterTrack: { height: 6, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.28)", overflow: "hidden" },
  posterFill: { height: 6, borderRadius: 99, backgroundColor: "#FFFFFF" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  pillText: { ...type.caption, fontSize: 11.5, fontWeight: "600" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  banner: {
    flexDirection: "row",
    gap: space(2.5),
    marginHorizontal: space(4),
    marginTop: space(4),
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.md,
    paddingVertical: space(3),
    paddingHorizontal: space(3.5),
    ...shadow,
  },
  bannerDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
});
