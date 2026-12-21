import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { DayView } from "../api";
import { inr } from "../format";
import { useT } from "../i18n";
import type { RootStackParamList } from "../navigation";
import { colors, tabular, type } from "../theme";
import { CashLine, IconTile, Total } from "./bits";
import { Row, Section } from "./ui";

/** The theatre's cash on this day, which opens its cash book. */
export function CashCard({ day }: { day: DayView }) {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { opening, cashIn, online, moneyOut, closing } = day.cash;
  const now = day.date === day.today && !day.closedAt;
  return (
    <Section title={t("Cash book")}>
      <Total>
        <CashLine label={t("Opening cash")} value={inr(opening)} />
        <CashLine label={t("Cash in from shows")} value={`+ ${inr(cashIn)}`} />
        <CashLine label={t("Money out")} value={`- ${inr(moneyOut)}`} />
        <CashLine label={now ? t("Cash now") : t("Closing cash")} value={inr(closing)} strong />
        {online ? <Text style={type.caption}>{t("{amount} more was paid online, so it isn't in the cash.", { amount: inr(online) })}</Text> : null}
      </Total>
      <Row
        left={<IconTile name="wallet-outline" />}
        title={t("Open the cash book")}
        subtitle={<Text style={[type.sub, tabular, { color: colors.muted }]}>{t("See the day, or add money out")}</Text>}
        onPress={() => navigation.navigate("CashBook", { theatreId: day.theatre.id, date: day.date })}
      />
    </Section>
  );
}
