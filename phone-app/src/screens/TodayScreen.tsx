import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api, sumOf, weekLine } from "../api";
import { useAuth } from "../auth";
import { Banner, IconTile, SummaryCard } from "../components/bits";
import { DAYS_BACK } from "../components/DaySwitch";
import { FillCard } from "../components/FillCard";
import { FindBox, LangToggle, matching, MANY } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Button, Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { daysBetween, fromDay, inr, longDate, shiftDay, shortDay, weekdayDay } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { useHelp, useIsAdmin } from "../support";
import { colors, radius, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const MOST_WAITING = 5;

/** The shows to fill under one heading for each day, in the order they came. */
function byDay<T extends { date: string }>(shows: T[]): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const s of shows) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  return [...days];
}
/** How often Today looks for shows that have just started, while it's open. */
const EVERY_MINUTE = 60_000;

/**
 * Today: for a manager, first what to fix and every show to fill, each one tap from its form; for an admin,
 * what to approve. Then the day's figures and the theatres. The arrows go to the days before.
 */
export default function TodayScreen({ navigation }: TabProps<"TodayTab">) {
  const t = useT();
  const { me, setTheatreId } = useAuth();
  const admin = useIsAdmin();
  const help = useHelp();
  const [find, setFind] = useState("");
  const [allWaiting, setAllWaiting] = useState(false);
  // Null for today; else the day the arrows went back to.
  const [day, setDay] = useState<string | null>(null);
  const userId = me?.user.id ?? "";
  const { data, error, refreshing, reload, refresh } = useLoad(() => api.today(day ?? undefined), day ? `${userId}|${day}` : userId);

  // A show that has just started appears without pulling down.
  useFocusEffect(
    useCallback(() => {
      const id = setInterval(() => void refresh(), EVERY_MINUTE);
      return () => clearInterval(id);
    }, [refresh]),
  );
  // The Today tab says how many shows are waiting: to fill and fix for a manager, to approve for an admin.
  const badge = !data ? 0 : admin ? data.waitingCount : (data.toEnterCount ?? data.toEnter.length) + data.sentBack.length;
  useEffect(() => {
    navigation.setOptions({ tabBarBadge: badge ? (badge > 99 ? "99+" : badge) : undefined });
  }, [navigation, badge]);

  // The day on screen.
  const shown = data ? data.date : null;
  const isToday = !!data && shown === data.today;
  const ago = data && shown ? daysBetween(shown, data.today) : 0;
  const goTo = (next: string) => setDay(data && next === data.today ? null : next);

  const header = (
    <TabHeader
      overline={shown ? longDate(fromDay(shown)) : undefined}
      title={isToday || !shown ? t("Today") : weekdayDay(shown)}
      right={<LangToggle />}
    />
  );
  const dayNav =
    data && shown ? (
      <View style={styles.dayNav}>
        <Arrow icon="chevron-back" label={t("Previous day")} off={ago >= DAYS_BACK} onPress={() => goTo(shiftDay(shown, -1))} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={type.strong}>{isToday ? t("Today") : ago === 1 ? t("Yesterday") : weekdayDay(shown)}</Text>
          {!isToday ? (
            <Pressable onPress={() => setDay(null)} hitSlop={8} accessibilityRole="button">
              <Text style={[type.caption, { color: colors.accentText }]}>{t("Back to today")}</Text>
            </Pressable>
          ) : null}
        </View>
        <Arrow icon="chevron-forward" label={t("Next day")} off={isToday} onPress={() => goTo(shiftDay(shown, 1))} />
      </View>
    ) : null;

  if (error && !data) return <HeaderOnly header={header}><ErrorState message={error} onRetry={reload} /></HeaderOnly>;
  if (!data) return <HeaderOnly header={header}><Loading /></HeaderOnly>;
  if (!data.theatres.length) {
    return (
      <HeaderOnly header={header}>
        <Empty title="No theatres yet" hint={admin ? "Add your theatres on the website. They show here then." : `Ask ${help.name || "the admin"} to give you your theatre. It shows here once they do.`} />
        {help.call && !admin ? (
          <View style={{ padding: space(4) }}>
            <Button title={t("Call the admin")} onPress={help.call} />
          </View>
        ) : null}
      </HeaderOnly>
    );
  }

  const date = shown ?? data.today;
  const manyTheatres = data.theatres.length > 1;
  const { sentBack: toFix, toEnter, waiting, waitingCount } = data;
  const open = data.theatres.filter((x) => x.running || x.movies.length);
  const theatres = matching(data.theatres, find, (x) => x.theatre);
  const first = allWaiting ? waiting : waiting.slice(0, MOST_WAITING);
  const toFillCount = data.toEnterCount ?? toEnter.length;
  const yesterday = shiftDay(data.today, -1);

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={reload}>
      {toFix.length ? (
        <Section title={t("Fix these first")}>
          {toFix.map((s) => (
            <Row
              key={`${s.theatreId}|${s.date}|${s.screenId}|${s.slotKey}`}
              left={<IconTile name="return-up-back-outline" />}
              title={[s.label, s.movieName].filter(Boolean).join(" · ")}
              subtitle={
                <View style={{ marginTop: 2, gap: 2 }}>
                  <Text style={type.sub}>{[s.theatreName, s.screenName, s.date === data.today ? t("Today") : shortDay(s.date)].join(" · ")}</Text>
                  <Text style={[type.sub, { color: colors.danger, lineHeight: 19 }]}>
                    {s.noteBy || t("The admin")}: {s.note}
                  </Text>
                </View>
              }
              onPress={() => {
                setTheatreId(s.theatreId);
                navigation.navigate("ShowEntry", { theatreId: s.theatreId, movieId: s.movieId, date: s.date, screenId: s.screenId, slotKey: s.slotKey });
              }}
            />
          ))}
        </Section>
      ) : null}

      {admin ? null : toEnter.length ? (
        <View style={{ marginTop: space(5) }}>
          <View style={styles.fillBanner}>
            <Ionicons name="create-outline" size={26} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.fillTitle}>
                {t("Fill these shows")} · {toFillCount}
              </Text>
              <Text style={styles.fillBannerHint}>Tap a show, type what it sold, and send it.</Text>
            </View>
          </View>
          {byDay(toEnter).map(([date, shows]) => {
            const late = date !== data.today;
            const name = date === data.today ? t("Today") : date === yesterday ? t("Yesterday") : weekdayDay(date);
            return (
              <View key={date}>
                <View style={styles.dayHead}>
                  <View style={[styles.dayDot, late && { backgroundColor: colors.danger }]} />
                  <Text style={[styles.dayName, late && { color: colors.danger }]}>{name}</Text>
                  <Text style={type.sub}>{shows.length === 1 ? t("1 show") : t("{n} shows", { n: shows.length })}</Text>
                  {late ? <Text style={styles.lateTag}>{t("Late")}</Text> : null}
                </View>
                {shows.map((s) => (
                  <FillCard
                    key={`${s.theatreId}|${s.date}|${s.screenId}|${s.slotKey}`}
                    show={s}
                    today={data.today}
                    yesterday={yesterday}
                    showTheatre={manyTheatres}
                    noDay
                    onPress={() => {
                      setTheatreId(s.theatreId);
                      const show = { theatreId: s.theatreId, date: s.date, screenId: s.screenId, slotKey: s.slotKey };
                      if (s.movieId) navigation.navigate("ShowEntry", { ...show, movieId: s.movieId });
                      else navigation.navigate("PickMovie", show);
                    }}
                  />
                ))}
              </View>
            );
          })}
          {toFillCount > toEnter.length ? (
            <Text style={[styles.fillHint, { marginTop: space(2) }]}>{toFillCount - toEnter.length} more after these.</Text>
          ) : null}
        </View>
      ) : !toFix.length ? (
        <View style={{ marginTop: space(5) }}>
          <Banner tone="success" title={t("All shows filled")} body="The next show appears here as soon as it starts." />
        </View>
      ) : null}

      {dayNav}
      {open.length ? (
        <SummaryCard
          date={date}
          isToday={isToday}
          totals={sumOf(open)}
          audience={open.reduce((n, x) => n + (x.tickets ?? 0), 0)}
          week={weekLine(open.map((x) => x.week))}
          done={open.reduce((n, x) => n + x.done, 0)}
          total={open.reduce((n, x) => n + x.slots, 0)}
        />
      ) : (
        <Banner tone="neutral" title={isToday ? "No movie is running today" : "No movie was running on this day"} />
      )}

      {waiting.length ? (
        <Section
          title={`${t("Waiting for your approval")} · ${waitingCount}`}
          footer={
            waitingCount > first.length
              ? allWaiting
                ? `The oldest ${first.length} are here. The rest follow as you approve these, or approve them together on the website.`
                : undefined
              : "Tap a show to check it, then approve it or send it back."
          }
        >
          {first.map((s) => (
            <Row
              key={s.id}
              left={<IconTile name="checkmark-done-outline" />}
              title={[s.label, s.movieName].filter(Boolean).join(" · ")}
              subtitle={
                <View style={{ marginTop: 2, gap: 2 }}>
                  <Text style={type.sub}>{[s.theatreName, s.screenName, s.date === data.today ? t("Today") : shortDay(s.date)].join(" · ")}</Text>
                  <Text style={type.caption}>
                    {[s.reason ? `${t("Didn't run")}: ${s.reason}` : `${s.tickets} tickets`, s.enteredBy].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              }
              right={s.reason ? undefined : <Text style={[type.strong, tabular]}>{inr(s.income)}</Text>}
              onPress={() => {
                setTheatreId(s.theatreId);
                navigation.navigate("ShowEntry", { theatreId: s.theatreId, movieId: s.movieId, date: s.date, screenId: s.screenId, slotKey: s.slotKey });
              }}
            />
          ))}
          {waiting.length > MOST_WAITING ? (
            <Row
              title={<Text style={[type.strong, { color: colors.accentText }]}>{allWaiting ? "Show fewer" : `Show ${waiting.length - MOST_WAITING} more`}</Text>}
              onPress={() => setAllWaiting(!allWaiting)}
              chevron={false}
            />
          ) : null}
        </Section>
      ) : admin ? (
        <View style={{ marginTop: space(5) }}>
          <Banner tone="success" title={t("You're up to date")} body="No show is waiting for your approval." />
        </View>
      ) : null}

      {data.theatres.length > MANY ? <FindBox value={find} onChange={setFind} /> : null}
      <Section
        title={admin ? t("All theatres") : t("Your theatres")}
        footer={theatres.more ? `${theatres.more} more. Type a name or place to find one.` : theatres.list.length ? undefined : "No theatre matches that."}
      >
        {theatres.list.map(({ theatre, running, movies, slots, done, sentBack, income, closedAt, upcoming }) => {
          const active = running > 0 || movies.length > 0;
          const line = active
            ? `${running === 1 ? "1 movie" : `${running} movies`} · ${done}/${slots} shows`
            : upcoming.length
              ? `${upcoming.map((u) => u.name).join(", ")} coming`
              : "No movie running";
          return (
            <Row
              key={theatre.id}
              left={<IconTile name="business-outline" />}
              title={theatre.name}
              subtitle={
                <View style={{ marginTop: 2, gap: 2 }}>
                  <Text style={type.sub}>{[theatre.station, line].filter(Boolean).join(" · ")}</Text>
                  {sentBack ? (
                    <Text style={[type.caption, { color: colors.danger }]}>{sentBack} sent back</Text>
                  ) : closedAt ? (
                    <Text style={[type.caption, { color: colors.success }]}>{t("Day closed")}</Text>
                  ) : null}
                </View>
              }
              right={active ? <Text style={[type.strong, tabular]}>{inr(income)}</Text> : undefined}
              onPress={() => {
                setTheatreId(theatre.id);
                navigation.navigate("Theatre", { theatreId: theatre.id, date });
              }}
            />
          );
        })}
      </Section>
    </Screen>
  );
}

function Arrow({ icon, label, off, onPress }: { icon: "chevron-back" | "chevron-forward"; label: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      hitSlop={8}
      style={({ pressed }) => [styles.arrow, pressed && { backgroundColor: colors.surface2 }, off && { opacity: 0.35 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={colors.accentText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fillBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginHorizontal: space(4),
    paddingVertical: space(3.5),
    paddingHorizontal: space(4),
    borderRadius: radius.card,
    backgroundColor: colors.accent,
  },
  fillTitle: { ...type.title, fontSize: 19, color: "#FFFFFF" },
  fillBannerHint: { ...type.sub, color: "rgba(255,255,255,0.88)", marginTop: 2 },
  fillHint: { ...type.sub, marginHorizontal: space(4), marginTop: 2 },
  dayHead: { flexDirection: "row", alignItems: "center", gap: space(2), marginHorizontal: space(4), marginTop: space(4), marginBottom: space(0.5) },
  dayDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  dayName: { ...type.strong, color: colors.accentText },
  lateTag: {
    ...type.caption,
    fontWeight: "700",
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: space(2),
    paddingVertical: 1,
    borderRadius: 99,
    overflow: "hidden",
  },
  dayNav: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    marginHorizontal: space(4),
    marginTop: space(4),
  },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
});
