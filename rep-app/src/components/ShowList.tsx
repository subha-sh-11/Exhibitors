import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { StyleSheet, Text, View } from "react-native";
import { isDone, type Slot } from "../api";
import { clock, inr } from "../format";
import type { RootStackParamList } from "../navigation";
import { colors, hairline, space, tabular, type } from "../theme";
import { StatusLabel } from "./bits";
import { Row } from "./ui";

/** A screen's show times. An empty one asks for the movie first; an entered one opens its figures. */
export function ShowList({ theatreId, date, shows }: { theatreId: string; date: string; shows: Slot[] }) {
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
                  <StatusLabel status={s.status} didNotRun={!!s.reason} />
                </View>
              </View>
            }
            onPress={() =>
              s.movieId
                ? navigation.navigate("ShowEntry", { theatreId, movieId: s.movieId, date, screenId: s.screenId, slotKey: s.slotKey })
                : navigation.navigate("PickMovie", { theatreId, date, screenId: s.screenId, slotKey: s.slotKey })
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
