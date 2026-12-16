import { Text, View } from "react-native";
import { api, sumOf } from "../api";
import { useOffice } from "../support";
import { useAuth } from "../auth";
import { Banner, IconTile, SummaryCard } from "../components/bits";
import { LangToggle } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Button, Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, fromDay, inr, longDate, shortDay } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { colors, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const MOST_TO_ENTER = 4;

/** Today: what to fix, what to enter next, then the rep's theatres. */
export default function TodayScreen({ navigation }: TabProps<"TodayTab">) {
  const t = useT();
  const { me, setTheatreId } = useAuth();
  const office = useOffice();
  const { data, error, refreshing, reload } = useLoad(() => api.today(), me?.rep.id ?? "");

  const header = <TabHeader overline={data ? longDate(fromDay(data.today)) : undefined} title={t("Today")} right={<LangToggle />} />;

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

  const manyTheatres = data.theatres.length > 1;
  const { sentBack: toFix, toEnter } = data;
  const open = data.theatres.filter((x) => x.running || x.movies.length);

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={reload}>
      {open.length ? (
        <SummaryCard
          totals={sumOf(open)}
          done={open.reduce((n, x) => n + x.done, 0)}
          total={open.reduce((n, x) => n + x.slots, 0)}
        />
      ) : null}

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
          <Banner tone="success" title={t("You're up to date")} body="Every show that has started is entered. The next one shows here when it starts." />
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
                navigation.navigate("Theatre", { theatreId: theatre.id, date: data.today });
              }}
            />
          );
        })}
      </Section>
    </Screen>
  );
}
