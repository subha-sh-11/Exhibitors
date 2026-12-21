import { Text } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import { IconTile } from "../components/bits";
import { LangToggle } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { tabular, type } from "../theme";
import { useLoad } from "../useLoad";

/** Today's report: every movie entered at each theatre. Each opens to its shows and what they collected. */
export default function ReportScreen({ navigation }: TabProps<"ReportTab">) {
  const t = useT();
  const { me, setTheatreId } = useAuth();
  const { data, error, refreshing, reload } = useLoad(() => api.today(), me?.user.id ?? "");

  const header = (
    <TabHeader overline={data ? longDate(fromDay(data.today)) : undefined} title={t("Daily report")} right={<LangToggle />} />
  );

  if (error && !data) return <HeaderOnly header={header}><ErrorState message={error} onRetry={reload} /></HeaderOnly>;
  if (!data) return <HeaderOnly header={header}><Loading /></HeaderOnly>;

  const rows = data.theatres.flatMap(({ theatre, date, closedAt, movies }) => movies.map((m) => ({ theatre, date, closedAt, m })));
  if (!rows.length) {
    return (
      <HeaderOnly header={header}>
        <Empty title="No shows entered yet today" hint="Movies show here once you enter a show for them." />
      </HeaderOnly>
    );
  }

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={reload}>
      <Section footer="What every movie's shows collected today: tickets, canteen, parking and other income.">
        {rows.map(({ theatre, date, closedAt, m }) => (
          <Row
            key={`${theatre.id}|${m.id}`}
            left={<IconTile name="reader-outline" />}
            title={m.name}
            subtitle={[theatre.name, m.dayName, `${m.shows} ${m.shows === 1 ? "show" : "shows"}`, closedAt ? t("Day closed") : null]
              .filter(Boolean)
              .join(" · ")}
            right={<Text style={[type.strong, tabular]}>{inr(m.income)}</Text>}
            onPress={() => {
              setTheatreId(theatre.id);
              navigation.navigate("DaySummary", { theatreId: theatre.id, date, movieId: m.id });
            }}
          />
        ))}
      </Section>
    </Screen>
  );
}
