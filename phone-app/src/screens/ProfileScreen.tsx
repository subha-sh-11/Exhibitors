import { Text, View } from "react-native";
import { useAuth } from "../auth";
import { IconTile } from "../components/bits";
import { LangToggle } from "../components/Pickers";
import { Screen } from "../components/Screen";
import { Avatar, TabHeader } from "../components/TabHeader";
import { Row, Section } from "../components/ui";
import { useT } from "../i18n";
import type { TabProps } from "../navigation";
import { useHelp, useIsAdmin, useMe } from "../support";
import { colors, space, type } from "../theme";

/** Their own details, their theatres, and who to call. */
export default function ProfileScreen({ navigation }: TabProps<"ProfileTab">) {
  const t = useT();
  const { signOut } = useAuth();
  const me = useMe();
  const admin = useIsAdmin();
  const help = useHelp();

  return (
    <Screen header={<TabHeader title={t("Profile")} right={<LangToggle />} />}>
      <View style={{ alignItems: "center", paddingTop: space(6), gap: space(1.5) }}>
        <Avatar name={me?.user.name} size={72} />
        <Text style={[type.title, { marginTop: space(2) }]}>{me?.user.name}</Text>
        <Text style={type.sub}>{(admin ? [t("Admin"), `${me?.theatres.length ?? 0} theatres`] : [t("Manager"), me?.user.phone]).filter(Boolean).join(" · ")}</Text>
      </View>

      {!admin && me?.theatres.length ? (
        <Section title={t("Your theatres")}>
          {me.theatres.map((th) => (
            <Row key={th.id} left={<IconTile name="business-outline" />} title={th.name} subtitle={`${th.station} · ${th.area}`} />
          ))}
        </Section>
      ) : null}

      <Section
        footer={
          admin
            ? "Here you can enter, approve and send back shows at every theatre. Movies, prices, managers, distributors and reports are on the website."
            : "You send each show. The admin approves it, or sends it back to you with a note."
        }
      >
        {admin ? null : (
          <Row
            left={<IconTile name="call-outline" />}
            title={t("Call the admin")}
            subtitle={help.phone ? [help.name, help.phone].filter(Boolean).join(" · ") : "No number has been added yet"}
            onPress={help.call}
          />
        )}
        <Row left={<IconTile name="help-circle-outline" />} title={t("Help")} onPress={() => navigation.navigate("Help")} />
      </Section>

      <Section>
        <Row title={<Text style={[type.strong, { color: colors.danger }]}>{t("Sign out")}</Text>} onPress={() => void signOut()} />
      </Section>
    </Screen>
  );
}
