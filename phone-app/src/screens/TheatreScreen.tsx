import { useLayoutEffect, useState } from "react";
import { Text, View } from "react-native";
import { api, audienceOf, isDone, sumOf } from "../api";
import { Banner, IconTile, SummaryCard } from "../components/bits";
import { CashCard } from "../components/CashCard";
import { DaySwitch } from "../components/DaySwitch";
import { Screen } from "../components/Screen";
import { ShowList } from "../components/ShowList";
import { ErrorState, Loading, Row, Section } from "../components/ui";
import { count, inr, shortDay } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

/** One theatre on one day. A multiplex lists its screens; a single-screen theatre goes straight to its show times. */
export default function TheatreScreen({ navigation, route }: ScreenProps<"Theatre">) {
  const t = useT();
  const { theatreId } = route.params;
  const [date, setDate] = useState(route.params.date);
  const { data, error, refreshing, reload } = useLoad(() => api.day(theatreId, date), `${theatreId}|${date}`);
  const name = data?.theatre.name;
  // This screen opens on today, so that's right until the server says otherwise.
  const days = <DaySwitch date={date} today={data?.today ?? route.params.date} onChange={setDate} />;

  useLayoutEffect(() => {
    if (name) navigation.setOptions({ title: name });
  }, [name, navigation]);

  // The day switch stays while another day loads, or when it can't.
  if (!data) {
    return (
      <Screen>
        {days}
        {error ? <ErrorState message={error} onRetry={reload} /> : <Loading />}
      </Screen>
    );
  }

  const slots = data.screens.flatMap((s) => s.shows);
  const canEnter = data.movies.some((m) => m.canEnter);
  const sentBack = slots.filter((s) => s.status === "SENT_BACK");
  const isToday = date === data.today;
  const oneScreen = data.screens.length === 1 ? data.screens[0] : null;
  // A multiplex always starts from its screens, even with one set up so far.
  const showTimes = data.multiplex ? null : oneScreen;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}>
        <Text style={type.eyebrow}>{[data.theatre.station, data.theatre.area].filter(Boolean).join(" · ")}</Text>
      </View>
      {days}

      {data.movies.length ? (
        <SummaryCard
          date={date}
          isToday={isToday}
          totals={sumOf(slots)}
          audience={audienceOf(slots)}
          week={data.week}
          done={slots.filter((s) => isDone(s.status)).length}
          total={slots.length}
        />
      ) : (
        <Banner
          tone="neutral"
          title={isToday ? "No movie is running today" : "No movie was running on this day"}
          body={
            data.upcoming.length
              ? "A movie is on its way. You'll enter its shows once it opens."
              : "When the admin adds a movie, it shows up here."
          }
        />
      )}

      <CashCard day={data} />

      <Section title={t("Canteen")}>
        <Row
          left={<IconTile name="fast-food-outline" />}
          title={t("Canteen stock")}
          subtitle={t("Opening, purchases, sales, wastage and closing")}
          onPress={() => navigation.navigate("Canteen", { theatreId, date })}
        />
      </Section>

      {sentBack.map((s) => (
        <Banner
          key={`${s.screenId}|${s.slotKey}`}
          tone="danger"
          title={`${t("Sent back")}: ${[oneScreen ? null : s.screenName, s.label, s.movieName].filter(Boolean).join(" · ")}`}
          body={s.note ?? "The admin wants this show checked."}
        />
      ))}

      {!data.screens.length ? (
        <Banner tone="neutral" title="No screens set up" body="The admin adds this theatre's screens on the website." />
      ) : !data.movies.length ? null : showTimes ? (
        <Section title={showTimes.seats ? `${showTimes.name} · ${t("{n} seats", { n: count(showTimes.seats) })}` : showTimes.name}>
          <ShowList theatreId={theatreId} date={date} shows={showTimes.shows} movies={data.movies} />
        </Section>
      ) : (
        <Section title={t("Screens")}>
          {data.screens.map((s) => {
            const entered = s.shows.filter((x) => x.status !== "OPEN");
            const names = [...new Set(entered.flatMap((x) => x.movieName ?? []))];
            const back = s.shows.filter((x) => x.status === "SENT_BACK").length;
            return (
              <Row
                key={s.id}
                left={<IconTile name="tv-outline" />}
                title={s.name}
                subtitle={
                  <View style={{ marginTop: 2, gap: 2 }}>
                    <Text style={type.sub}>
                      {entered.length}/{s.shows.length} shows{names.length ? ` · ${names.join(", ")}` : ""}
                    </Text>
                    {back ? <Text style={[type.caption, { color: colors.danger }]}>{back} sent back</Text> : null}
                  </View>
                }
                right={<Text style={[type.strong, tabular]}>{inr(sumOf(entered).income)}</Text>}
                onPress={() => navigation.navigate("ScreenShows", { theatreId, screenId: s.id, date })}
              />
            );
          })}
        </Section>
      )}

      {data.movies.length ? (
        <Section
          footer={
            data.closedAt
                ? "This day is closed. Changing or adding a show opens it again."
                : "When every show is in, close the day."
          }
        >
          {canEnter && data.screens.length ? (
            <Row left={<IconTile name="add" />} title={t("Add an extra show")} onPress={() => navigation.navigate("AddShow", { theatreId, date })} />
          ) : null}
          <Row
            left={<IconTile name="reader-outline" />}
            title={t("Day summary")}
            subtitle={data.closedAt ? t("Day closed") : t("Close the day")}
            onPress={() => navigation.navigate("DaySummary", { theatreId, date })}
          />
        </Section>
      ) : null}

      {data.upcoming.length ? (
        <Section title={t("Coming up")}>
          {data.upcoming.map((u) => (
            <Row
              key={u.id}
              left={<IconTile name="time-outline" />}
              title={u.name}
              subtitle={[
                u.language,
                u.settingUp ? "Being set up" : u.opensOn ? `Opens ${shortDay(u.opensOn)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}
