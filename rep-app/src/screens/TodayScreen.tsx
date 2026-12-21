import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api, sumOf, weekLine } from "../api";
import { useOffice } from "../support";
import { useAuth } from "../auth";
import { Banner, IconTile, SummaryCard } from "../components/bits";
import { DAYS_BACK } from "../components/DaySwitch";
import { LangToggle } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Button, Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, daysBetween, fromDay, inr, longDate, shiftDay, shortDay, weekdayDay } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { colors, radius, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const MOST_TO_ENTER = 4;

/** Today: what to fix, what to enter next, then the manager's theatres. The arrows go to the days before. */
export default function TodayScreen({ navigation }: TabProps<"TodayTab">) {
  const t = useT();
  const { me, setTheatreId } = useAuth();
  const office = useOffice();
  // Null for today; else the day the arrows went back to.
  const [day, setDay] = useState<string | null>(null);
  const repId = me?.rep.id ?? "";
  const { data, error, refreshing, reload } = useLoad(() => api.today(day ?? undefined), day ? `${repId}|${day}` : repId);

  // The day on screen. An older server only ever sends today.
  const shown = data ? (data.date ?? data.today) : null;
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
        <Empty title="No theatres yet" hint={`Ask ${office.name || "the office"} to give you your theatre. It shows here once they do.`} />
        {office.call ? (
          <View style={{ padding: space(4) }}>
            <Button title={t("Call the office")} onPress={office.call} />
          </View>
        ) : null}
      </HeaderOnly>
    );
  }

  const date = shown ?? data.today;
  const manyTheatres = data.theatres.length > 1;
  const { sentBack: toFix, toEnter } = data;
  const open = data.theatres.filter((x) => x.running || x.movies.length);

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={reload}>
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
                    {s.noteBy || t("The office")}: {s.note}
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

      {toEnter.length ? (
        <Section
          title={t("To enter")}
          footer={toEnter.length > MOST_TO_ENTER ? `${toEnter.length - MOST_TO_ENTER} more. Open the theatre to see them all.` : "Send each one when the show ends."}
        >
          {toEnter.slice(0, MOST_TO_ENTER).map((s) => (
            <Row
              key={`${s.theatreId}|${s.screenId}|${s.slotKey}`}
              left={<IconTile name="create-outline" />}
              title={[s.label, s.time ? clock(s.time) : null].filter(Boolean).join(" · ")}
              subtitle={[manyTheatres ? s.theatreName : null, s.screenName].filter(Boolean).join(" · ")}
              onPress={() => {
                setTheatreId(s.theatreId);
                navigation.navigate("PickMovie", { theatreId: s.theatreId, date: s.date, screenId: s.screenId, slotKey: s.slotKey });
              }}
            />
          ))}
        </Section>
      ) : open.length && !toFix.length ? (
        <View style={{ marginTop: space(5) }}>
          <Banner
            tone="success"
            title={t("You're up to date")}
            body={isToday ? "Every show that has started is entered. The next one shows here when it starts." : "Every show on this day is entered."}
          />
        </View>
      ) : null}

      <Section title={t("Your theatres")}>
        {data.theatres.map(({ theatre, running, movies, slots, done, sentBack, income, closedAt, upcoming }) => {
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
                    <Text style={[type.caption, { color: colors.danger }]}>{sentBack} sent back by the office</Text>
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
