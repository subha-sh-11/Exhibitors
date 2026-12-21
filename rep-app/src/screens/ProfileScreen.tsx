import { Text, View } from "react-native";
import { useAuth } from "../auth";
import { IconTile } from "../components/bits";
import { LangToggle } from "../components/Pickers";
import { Screen } from "../components/Screen";
import { Avatar, TabHeader } from "../components/TabHeader";
import { Row, Section } from "../components/ui";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { useMe, useOffice } from "../support";
import { colors, space, type } from "../theme";

/** The rep's own details, what they do, their theatres, and who to call. */
export default function ProfileScreen({ navigation }: TabProps<"ProfileTab">) {
  const t = useT();
  const { signOut } = useAuth();
  const me = useMe();
  const office = useOffice();

  return (
    <Screen header={<TabHeader title={t("Profile")} right={<LangToggle />} />}>
      <View style={{ alignItems: "center", paddingTop: space(6), gap: space(1.5) }}>
        <Avatar name={me?.rep.name} size={72} />
        <Text style={[type.title, { marginTop: space(2) }]}>{me?.rep.name}</Text>
        <Text style={type.sub}>{[t(me?.rep.kind === "manager" ? "Manager" : "Representative"), me?.rep.phone].filter(Boolean).join(" · ")}</Text>
      </View>

      {me?.theatres.length ? (
        <Section title={t("Your theatres")}>
          {me.theatres.map((th) => (
            <Row key={th.id} left={<IconTile name="business-outline" />} title={th.name} subtitle={`${th.station} · ${th.area}`} />
          ))}
        </Section>
      ) : null}

      <Section footer="You send each show. The office approves it, or sends it back to you with a note.">
        <Row
          left={<IconTile name="call-outline" />}
          title={t("Call the office")}
          subtitle={office.phone ? [office.name, office.phone].filter(Boolean).join(" · ") : "The office hasn't added a number yet"}
          onPress={office.call}
        />
        <Row left={<IconTile name="help-circle-outline" />} title={t("Help")} onPress={() => navigation.navigate("Help")} />
      </Section>

      <Section>
        <Row title={<Text style={[type.strong, { color: colors.danger }]}>{t("Sign out")}</Text>} onPress={() => void signOut()} />
      </Section>
    </Screen>
  );
}
