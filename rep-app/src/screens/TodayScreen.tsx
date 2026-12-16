import { Text, View } from "react-native";
import { api, sumOf } from "../api";
import { useAuth } from "../auth";
import { IconTile, SummaryCard } from "../components/bits";
import { LangToggle } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { colors, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

/** Today: the rep's theatres. Each opens to its screens. */
export default function TodayScreen({ navigation }: TabProps<"TodayTab">) {
  const t = useT();
  const { me, setTheatreId } = useAuth();
  const { data, error, refreshing, reload } = useLoad(() => api.today(), me?.rep.id ?? "");

  const header = <TabHeader overline={data ? longDate(fromDay(data.today)) : undefined} title={t("Today")} right={<LangToggle />} />;

  if (error && !data) return <HeaderOnly header={header}><ErrorState message={error} onRetry={reload} /></HeaderOnly>;
  if (!data) return <HeaderOnly header={header}><Loading /></HeaderOnly>;
  if (!data.theatres.length) {
    return (
      <HeaderOnly header={header}>
        <Empty title="No theatres yet" hint="Ask the office to assign your theatre to you under Theatres." />
      </HeaderOnly>
    );
  }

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
