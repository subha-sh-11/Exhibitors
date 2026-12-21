import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { StyleSheet, Text, View } from "react-native";
import { isDone, type DayMovie, type Slot } from "../api";
import { clock, inr } from "../format";
import { showTarget, type RootStackParamList } from "../navigation";
import { colors, hairline, space, tabular, type } from "../theme";
import { StatusLabel } from "./bits";
import { Row } from "./ui";

/** A screen's show times. An entered one opens its figures. An empty one asks for the movie first, unless only one is running. */
export function ShowList({ theatreId, date, shows, movies }: { theatreId: string; date: string; shows: Slot[]; movies: DayMovie[] }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <>
      {shows.map((s, i) => (
        <View key={s.slotKey}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <Row
            title={s.label}
            subtitle={[
              s.time ? `${clock(s.time)}${s.timeReason ? " (moved)" : ""}` : s.isExtra ? "Extra show" : null,
              s.movieName,
              s.reason,
            ]
              .filter(Boolean)
              .join(" · ")}
            right={
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text style={[type.strong, tabular, !isDone(s.status) && { color: colors.muted }]}>
                  {s.status === "OPEN" || s.reason ? "—" : inr(s.income)}
                </Text>
                <View>
                  <StatusLabel status={s.status} didNotRun={!!s.reason} startsLater={s.startsLater} />
                </View>
              </View>
            }
            onPress={
              s.movieId
                ? () => navigation.navigate("ShowEntry", { theatreId, movieId: s.movieId!, date, screenId: s.screenId, slotKey: s.slotKey })
                : () => navigation.navigate(...showTarget({ theatreId, date, screenId: s.screenId, slotKey: s.slotKey }, movies))
            }
          />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  divider: { height: hairline, backgroundColor: colors.separator, marginLeft: space(4) },
});
