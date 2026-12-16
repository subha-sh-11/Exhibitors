import { Text, View } from "react-native";
import { api, type HistoryDay } from "../api";
import { Pill } from "../components/bits";
import { useAuth } from "../auth";
import { LangToggle, TheatreSwitch } from "../components/Pickers";
import { HeaderOnly, Screen } from "../components/Screen";
import { TabHeader } from "../components/TabHeader";
import { Empty, ErrorState, Loading, Row, Section } from "../components/ui";
import { inr, weekdayDay } from "../format";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const STATE: Record<HistoryDay["status"], [string, "success" | "info" | "danger"]> = {
  APPROVED: ["Approved", "success"],
  PENDING: ["Waiting for the office", "info"],
  SENT_BACK: ["Sent back", "danger"],
};

export default function HistoryScreen({ navigation }: TabProps<"HistoryTab">) {
  const t = useT();
  const { me, theatreId } = useAuth();
  const { data, error, refreshing, reload } = useLoad(() => api.history(theatreId!), theatreId ?? "");
  const theatreName = me?.theatres.find((x) => x.id === theatreId)?.name;

  const header = (
    <>
      <TabHeader overline={theatreName} title={t("History")} right={<LangToggle />} />
      <TheatreSwitch />
    </>
  );

  if (!theatreId) return <HeaderOnly header={header}><Empty title="No theatres yet" /></HeaderOnly>;
  if (error && !data) return <HeaderOnly header={header}><ErrorState message={error} onRetry={reload} /></HeaderOnly>;
  if (!data) return <HeaderOnly header={header}><Loading /></HeaderOnly>;
  if (!data.days.length) {
    return (
      <HeaderOnly header={header}>
        <Empty title="Nothing here yet" hint="Days you've entered shows for will show up here." />
      </HeaderOnly>
    );
  }

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={reload}>
      <Section footer="Open a day to see its shows. You can still enter shows for a past day until the office approves them.">
        {data.days.map((d) => {
          const [label, tone] = STATE[d.status];
          return (
            <Row
              key={d.date}
              title={d.date === data.today ? `${t("Today")} · ${weekdayDay(d.date)}` : weekdayDay(d.date)}
              subtitle={
                <View style={{ marginTop: 2, gap: space(1.5) }}>
                  <Text style={type.sub}>
                    {d.movies.map((m) => [m.name, m.dayName].filter(Boolean).join(" ")).join(", ")}
                    {d.closed && d.status !== "APPROVED" ? ` · ${t("Day closed")}` : ""}
                  </Text>
                  <Text style={[type.caption, tabular]}>
                    {d.shows === 1 ? t("1 show") : t("{n} shows", { n: d.shows })} · {t("Tickets")} {inr(d.ticketTotal)} · {t("Canteen")} {inr(d.canteenTotal)} · {t("Parking")} {inr(d.parkingTotal)}
                    {d.otherTotal ? ` · ${t("Other")} ${inr(d.otherTotal)}` : ""}
                  </Text>
                  <Pill tone={tone} label={t(label)} />
                </View>
              }
              right={<Text style={[type.strong, tabular]}>{inr(d.income)}</Text>}
              onPress={() => navigation.navigate("DaySummary", { theatreId, date: d.date })}
            />
          );
        })}
      </Section>
    </Screen>
  );
}
