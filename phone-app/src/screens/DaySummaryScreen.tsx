import { useLayoutEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api, sumOf } from "../api";
import { Banner, Card, Split, StatusLabel } from "../components/bits";
import { CashCard } from "../components/CashCard";
import { Screen } from "../components/Screen";
import { Button, ErrorState, Loading } from "../components/ui";
import { clock, dateTime, fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, hairline, radius, shadow, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A day's shows and what they collected, for one movie or the whole theatre, and where the day is closed. */
export default function DaySummaryScreen({ navigation, route }: ScreenProps<"DaySummary">) {
  const t = useT();
  const { theatreId, date, movieId } = route.params;
  const { data, error, refreshing, reload } = useLoad(() => api.day(theatreId, date), `${theatreId}|${date}`);
  const [busy, setBusy] = useState(false);
  const [closeError, setCloseError] = useState("");

  const movie = movieId ? data?.movies.find((m) => m.id === movieId) : undefined;
  const movieName = movie?.name;
  useLayoutEffect(() => {
    if (movieName) navigation.setOptions({ title: movieName });
  }, [movieName, navigation]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const slots = data.screens.flatMap((s) => s.shows);
  const rows = slots.filter((s) => s.status !== "OPEN" && (!movieId || s.movieId === movieId));
  const totals = sumOf(rows);
  const manyScreens = data.screens.length > 1;
  // Closing is for the whole theatre, even when only one movie is listed here.
  const back = slots.filter((s) => s.status === "SENT_BACK").length;
  const empty = slots.filter((s) => s.status === "OPEN").length;

  const close = async () => {
    setBusy(true);
    setCloseError("");
    try {
      await api.closeDay(theatreId, date);
      await reload();
    } catch (e) {
      setCloseError(e instanceof Error ? e.message : "Could not close the day.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={styles.head}>
        <Text style={styles.overline}>{[data.theatre.name, movie?.dayName].filter(Boolean).join(" · ")}</Text>
        <Text style={type.sub}>{longDate(fromDay(date))}</Text>
      </View>

      <Card>
        <View style={styles.totalRow}>
          <Text style={type.sub}>
            {t("Collected")} · {plural(rows.filter((s) => !s.reason).length, "show", "shows")}
          </Text>
          <Text style={[styles.total, tabular]}>{inr(totals.income)}</Text>
        </View>
        <View style={styles.divider} />
        <Split totals={totals} />
      </Card>
      {movieId ? null : <CashCard day={data} />}

      {rows.length ? (
        <View style={styles.table}>
          {rows.map((s, i) => (
            <Pressable
              key={`${s.screenId}|${s.slotKey}`}
              accessibilityRole="button"
              onPress={() =>
                s.movieId && navigation.navigate("ShowEntry", { theatreId, movieId: s.movieId, date, screenId: s.screenId, slotKey: s.slotKey })
              }
              style={({ pressed }) => [styles.tr, i > 0 && styles.rowLine, pressed && { backgroundColor: colors.surface2 }]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.strong} numberOfLines={1}>
                  {[manyScreens ? s.screenName : null, s.label, s.time ? clock(s.time) : null].filter(Boolean).join(" · ")}
                </Text>
                {movieId ? null : (
                  <Text style={type.caption} numberOfLines={1}>
                    {s.movieName}
                  </Text>
                )}
                <Text style={[type.caption, tabular]}>
                  {s.reason ??
                    [
                      ["Tickets", s.ticketTotal],
                      ["Canteen", s.canteenTotal],
                      ["Parking", s.parkingTotal],
                      ["Other", s.otherTotal],
                    ]
                      .filter(([, n]) => n)
                      .map(([label, n]) => `${t(String(label))} ${inr(Number(n))}`)
                      .join(" · ")}
                </Text>
                <StatusLabel status={s.status} didNotRun={!!s.reason} />
              </View>
              <Text style={[type.strong, tabular]}>{s.reason ? "—" : inr(s.income)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {data.closedAt ? (
        <Banner
          tone="success"
          title={t("Day closed")}
          body={`Closed on ${dateTime(data.closedAt)}. Changing a show opens it again.`}
        />
      ) : !data.movies.length ? (
        <Banner tone="info" title="No shows" body="No movie was running on this day." />
      ) : (
        <View style={styles.footer}>
          <Text style={[type.caption, { textAlign: "center", lineHeight: 17 }]}>
            {back
              ? `${plural(back, "show was", "shows were")} sent back. Correct ${back === 1 ? "it" : "them"} first.`
              : empty
                ? `${plural(empty, "show time is", "show times are")} empty. Closing the day means nothing played then.`
                : "Every show is in. Closing the day means its figures are complete, and tomorrow opens with this cash."}
          </Text>
          {closeError ? <Text style={[type.sub, { color: colors.danger, textAlign: "center" }]}>{closeError}</Text> : null}
          <Button title={t("Close the day")} onPress={close} loading={busy} disabled={back > 0} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: space(4), paddingTop: space(4) },
  overline: { ...type.eyebrow, marginBottom: space(1) },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  total: { ...type.largeTitle, fontSize: 26, letterSpacing: -0.65 },
  divider: { height: hairline, backgroundColor: colors.separator },
  table: {
    marginHorizontal: space(4),
    marginTop: space(5),
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
    ...shadow,
  },
  tr: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  rowLine: { borderTopWidth: hairline, borderTopColor: colors.separator },
  footer: { marginHorizontal: space(4), marginTop: space(5), gap: space(3) },
});
