import { useState } from "react";
import { Text, View } from "react-native";
import { api, ONLINE } from "../api";
import { Banner, CashLine, IconTile, Total } from "../components/bits";
import { DaySwitch } from "../components/DaySwitch";
import { Screen } from "../components/Screen";
import { ErrorState, Loading, Row, Section } from "../components/ui";
import { inr } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

/** One day of a theatre's cash book: the cash that came in, the money that went out, and what should be left. */
export default function CashBookScreen({ navigation, route }: ScreenProps<"CashBook">) {
  const t = useT();
  const { theatreId } = route.params;
  const [date, setDate] = useState(route.params.date);
  const { data, error, refreshing, reload } = useLoad(() => api.cashBook(theatreId, date), `cash|${theatreId}|${date}`);
  const [today, setToday] = useState<string | null>(null);
  if (data && data.today !== today) setToday(data.today);
  const days = today ? <DaySwitch date={date} today={today} onChange={setDate} /> : null;

  if (!data) {
    return (
      <Screen>
        {days}
        {error ? <ErrorState message={error} onRetry={reload} /> : <Loading />}
      </Screen>
    );
  }

  const { cash, entries, theatre } = data;
  const cameIn = [
    ["Tickets", data.ticketTotal],
    ["Canteen", data.canteenTotal],
    ["Parking", data.parkingTotal],
    ["Other income", data.otherTotal],
  ] as const;
  const left = date === data.today ? t("Cash now") : t("Closing cash");

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}>
        <Text style={type.eyebrow}>{theatre.name}</Text>
      </View>
      {days}

      <Section title={t("Money in")}>
        <Total>
          <CashLine label={t("Opening cash")} value={inr(cash.opening)} />
          {cameIn.map(([label, value]) => (value ? <CashLine key={label} label={t(label)} value={inr(value)} /> : null))}
          {ONLINE.map((o) => (data.onlineBy[o.key] ? <CashLine key={o.key} label={`${t("Less")} ${t(o.title)}`} value={inr(-data.onlineBy[o.key])} /> : null))}
        </Total>
      </Section>

      <Section title={t("Money out")} footer={data.canAdd ? undefined : "Only the admin can add money out this far back."}>
        {entries.map((e) => (
          <Row
            key={e.id}
            title={t(e.title)}
            subtitle={[e.note, `by ${e.enteredBy}`].filter(Boolean).join(" · ")}
            right={<Text style={[type.strong, tabular]}>{inr(e.amount)}</Text>}
            onPress={e.canChange ? () => navigation.navigate("MoneyOut", { theatreId, date, entry: e }) : undefined}
          />
        ))}
        {entries.length ? null : <Row title={<Text style={type.sub}>{t("Nothing went out.")}</Text>} />}
        {data.canAdd ? (
          <Row left={<IconTile name="add" />} title={t("Add money out")} onPress={() => navigation.navigate("MoneyOut", { theatreId, date })} />
        ) : null}
      </Section>

      <Section footer="Count the cash and check it against this. If it's different, look for a show or money out that isn't entered.">
        <Total>
          <CashLine label={left} value={inr(cash.closing)} strong />
        </Total>
      </Section>
      {cash.closing < 0 ? <Banner tone="danger" title={t("More went out than came in")} body="Check for a show that isn't entered yet, or a wrong amount." /> : null}
    </Screen>
  );
}
