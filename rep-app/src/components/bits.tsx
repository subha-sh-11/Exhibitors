import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ShowStatus, Totals } from "../api";
import { inr } from "../format";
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
export function StatusLabel({ status, didNotRun }: { status: ShowStatus; didNotRun?: boolean }) {
  const t = useT();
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

/** Orange poster card with what the day has collected so far. */
export function SummaryCard({ totals, done, total }: { totals: Totals; done: number; total: number }) {
  const t = useT();
  const pct = total ? Math.min(1, done / total) : 0;
  return (
    <LinearGradient {...poster} colors={poster.colors} locations={poster.locations} style={styles.poster}>
      <View style={styles.bulb} pointerEvents="none" />
      <View>
        <Text style={styles.posterLabel}>{t("Collected so far")}</Text>
        <Text style={[styles.posterValue, { fontSize: 28 }, tabular]} numberOfLines={1}>
          {inr(totals.income)}
        </Text>
      </View>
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
            <Text style={styles.posterNote}>{t(label)}</Text>
            <Text style={[styles.posterPart, tabular]} numberOfLines={1} adjustsFontSizeToFit>
              {inr(value)}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ gap: space(2) }}>
        <Text style={styles.posterNote}>{t("{n} of {total} shows entered", { n: done, total })}</Text>
        <View style={styles.posterTrack}>
          <View style={[styles.posterFill, { width: `${pct * 100}%` }]} />
        </View>
      </View>
    </LinearGradient>
  );
}

/** Tickets, canteen, parking and other side by side, under a total. */
export function Split({ totals }: { totals: Totals }) {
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
  poster: {
    marginHorizontal: space(4),
    marginTop: space(4),
    borderRadius: radius.lg,
    padding: space(4.5),
    gap: space(4),
    overflow: "hidden",
  },
  bulb: {
    position: "absolute",
    right: -40,
    bottom: -60,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  posterLabel: { ...type.eyebrow, color: "rgba(255,255,255,0.85)" },
  posterValue: { ...type.largeTitle, fontSize: 24, color: "#FFFFFF", marginTop: space(1) },
  posterPart: { ...type.strong, fontSize: 15, color: "#FFFFFF", marginTop: 2 },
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
