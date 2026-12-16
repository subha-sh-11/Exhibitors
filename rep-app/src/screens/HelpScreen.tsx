import { Text } from "react-native";
import { IconTile } from "../components/bits";
import { Screen } from "../components/Screen";
import { Row, Section } from "../components/ui";
import { useT } from "../i18n";
import { useOffice } from "../support";
import { type } from "../theme";

const TOPICS: [string, string][] = [
  [
    "Your part, and the office's",
    "You send each show from your theatres. A manager at the office checks it, then approves it or sends it back to you with a note. Once it's approved it can't be changed. The office also adds the movies, the usual prices and your theatres, so call them if one of those is wrong.",
  ],
  [
    "After every show",
    "Open the theatre and the screen, tap the show and select the movie. Enter how many tickets sold in each seat class, how many of each canteen item sold, how many vehicles parked, and anything else the theatre charged for. The app adds it all up. Send it as soon as the show ends, and the office sees it straight away.",
  ],
  [
    "Prices",
    "Each show starts at the latest prices for that movie, from the office or your last show. If this show was charged something else, change the price on it. Your new price carries on to that movie's next shows here until the office sets a newer one.",
  ],
  [
    "Something not on the list",
    "Tap Add a seat class, Add an item, Add a vehicle type or Add other income, name it, then enter its price and how many. It's on the list for the next show too.",
  ],
  [
    "If the office sends a show back",
    "It's at the top of Today under Fix these first, with the office's note, whichever day it's from. Tap it, correct the numbers and resubmit.",
  ],
  [
    "Selecting the movie",
    "You select the movie every time, because a screen can play different movies in one day. Selected the wrong one? Open the show, tap Wrong movie? and enter it again.",
  ],
  [
    "Extra shows",
    "For a show beyond the usual timings, open the theatre and tap Add an extra show. Pick the screen, name it, give the start time, then select the movie.",
  ],
  [
    "Shows that didn't run",
    "Open the show, select the movie, tap This show didn't run and pick the reason. The office sees it with your report.",
  ],
  [
    "A show you missed",
    "Use the arrows at the top of the theatre to go back up to seven days. You can enter or correct a show until the office approves it.",
  ],
  [
    "Closing the day",
    "When every show is in, open Day summary and close the day. A show time you left empty counts as nothing played. If you change a show afterwards, close the day again.",
  ],
  [
    "New movies",
    "When the office adds a movie, it shows under Coming up. You can select it for a show from the day it opens.",
  ],
];

export default function HelpScreen() {
  const t = useT();
  const office = useOffice();

  return (
    <Screen>
      <Section footer="Stuck, or something looks wrong? Call the office.">
        <Row
          left={<IconTile name="call-outline" />}
          title={t("Call the office")}
          subtitle={office.phone ? [office.name, office.phone].filter(Boolean).join(" · ") : "The office hasn't added a number yet"}
          onPress={office.call}
        />
      </Section>

      <Section title={t("How to")}>
        {TOPICS.map(([title, body]) => (
          <Row key={title} title={title} subtitle={<Text style={[type.sub, { marginTop: 3, lineHeight: 19 }]}>{body}</Text>} />
        ))}
      </Section>
    </Screen>
  );
}
