import { useLayoutEffect } from "react";
import { Text, View } from "react-native";
import { api } from "../api";
import { IconTile } from "../components/bits";
import { Screen } from "../components/Screen";
import { ShowList } from "../components/ShowList";
import { ErrorState, Loading, Row, Section } from "../components/ui";
import { count, fromDay, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { space, type } from "../theme";
import { useLoad } from "../useLoad";

/** One screen on one day: its show times to fill in. */
export default function ScreenShowsScreen({ navigation, route }: ScreenProps<"ScreenShows">) {
  const t = useT();
  const { theatreId, screenId, date } = route.params;
  const { data, error, refreshing, reload } = useLoad(() => api.day(theatreId, date), `${theatreId}|${date}`);
  const screen = data?.screens.find((s) => s.id === screenId);
  const name = screen?.name;

  useLayoutEffect(() => {
    if (name) navigation.setOptions({ title: name });
  }, [name, navigation]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!screen) return <ErrorState message="This screen isn't at this theatre any more." onRetry={reload} />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}>
        <Text style={type.eyebrow}>
          {[data.theatre.name, screen.seats ? t("{n} seats", { n: count(screen.seats) }) : null].filter(Boolean).join(" · ")}
        </Text>
        <Text style={[type.sub, { marginTop: space(1) }]}>{longDate(fromDay(date))}</Text>
      </View>

      <Section
        title={t("Shows")}
        footer={
          data.movies.filter((m) => m.canEnter).length > 1
            ? "Tap a show and select the movie that played. Leave a show empty if nothing played."
            : "Tap a show to enter what it sold. Leave a show empty if nothing played."
        }
      >
        <ShowList theatreId={theatreId} date={date} shows={screen.shows} movies={data.movies} />
      </Section>

      {data.movies.some((m) => m.canEnter) ? (
        <Section>
          <Row left={<IconTile name="add" />} title={t("Add an extra show")} onPress={() => navigation.navigate("AddShow", { theatreId, date, screenId })} />
        </Section>
      ) : null}
    </Screen>
  );
}
