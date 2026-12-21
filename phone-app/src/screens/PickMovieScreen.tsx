import { useEffect, useLayoutEffect } from "react";
import { Text, View } from "react-native";
import { api } from "../api";
import { IconTile } from "../components/bits";
import { Screen } from "../components/Screen";
import { ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, fromDay, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { space, type } from "../theme";
import { useLoad } from "../useLoad";

/** Which movie this show was, when more than one is running. With only one, it opens the show itself. */
export default function PickMovieScreen({ navigation, route }: ScreenProps<"PickMovie">) {
  const t = useT();
  const { theatreId, date, screenId, slotKey, draft } = route.params;
  const { data, error, refreshing, reload } = useLoad(() => api.day(theatreId, date), `${theatreId}|${date}`);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("Select the movie") });
  }, [navigation, t]);

  // Reached from Today or an extra show with only one movie running: nothing to choose.
  const only = data?.movies.filter((m) => m.canEnter);
  const onlyId = only?.length === 1 ? only[0].id : null;
  useEffect(() => {
    if (onlyId) navigation.replace("ShowEntry", { theatreId, movieId: onlyId, date, screenId, slotKey, draft });
  }, [onlyId, navigation, theatreId, date, screenId, slotKey, draft]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data || onlyId) return <Loading />;

  const screen = data.screens.find((s) => s.id === screenId);
  const slot = screen?.shows.find((s) => s.slotKey === slotKey);
  const label = draft?.label ?? slot?.label;
  const time = draft?.time ?? slot?.time;
  const movies = data.movies.filter((m) => m.canEnter);

  if (!movies.length) return <ErrorState message="No movie was open on this day." onRetry={reload} />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}>
        <Text style={type.eyebrow}>{[screen?.name, label, time ? clock(time) : null].filter(Boolean).join(" · ")}</Text>
        <Text style={[type.sub, { marginTop: space(1) }]}>{longDate(fromDay(date))}</Text>
      </View>

      <Section title={t("Which movie played?")} footer="Not on the list? The admin adds movies and sets them to running on the website.">
        {movies.map((m) => (
          <Row
            key={m.id}
            left={<IconTile name="film-outline" />}
            title={m.name}
            subtitle={[m.language, m.dayName].filter(Boolean).join(" · ")}
            onPress={() => navigation.replace("ShowEntry", { theatreId, movieId: m.id, date, screenId, slotKey, draft })}
          />
        ))}
      </Section>
    </Screen>
  );
}
