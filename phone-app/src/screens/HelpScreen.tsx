import { Text } from "react-native";
import { IconTile } from "../components/bits";
import { Screen } from "../components/Screen";
import { Row, Section } from "../components/ui";
import { useT } from "../i18n";
import { useHelp, useIsAdmin } from "../support";
import { type } from "../theme";

type Topic = [string, string];

const ENTERING: Topic[] = [
  [
    "After every show",
    "Each show is at the top of Today under Fill these shows as soon as it starts, with any you missed in the last week. Tap Fill now. If the movie is wrong, tap Change the movie at the bottom. Type how many tickets sold in each seat class. Under Parking, type how many cars, autos, bikes and cycles were parked: the amount works itself out. Then type one total for the canteen and one for any other income, in whole rupees. Under Paid online, type how much of all that came by the swiping machine (EDC), Viben, Zomato (District) and any other online way. The app adds it all up. Send it as soon as the show ends.",
  ],
];

const MANAGER: Topic[] = [
  [
    "Your part, and the admin's",
    "You send each show from your theatres. The admin checks it, then approves it or sends it back to you with a note. Once it's approved it can't be changed. The admin also sets the movies, the ticket prices and your theatres, so call them if one of those is wrong.",
  ],
  ...ENTERING,
  ["Ticket prices", "The admin sets them, so you only type how many sold. If a price is wrong, call the admin before you send the show."],
  [
    "If a show is sent back",
    "It's at the top of Today under Fix these first, with the admin's note, whichever day it's from. Tap it, correct the numbers and resubmit.",
  ],
];

const ADMIN: Topic[] = [
  [
    "Approving shows",
    "Shows the managers have sent are at the top of Today. Tap one, check its numbers, and approve it. If something looks wrong, send it back with a note, or correct it yourself.",
  ],
  ...ENTERING,
  ["Correcting an approved show", "Open it and tap Reopen to change it. Save the right numbers, then approve it again."],
  ["Everything else", "Movies, ticket prices, theatres, managers, distributors and reports are on the website. Sign in there with the same username and password."],
];

const BOTH: Topic[] = [
  [
    "Selecting the movie",
    "You select the movie every time, because a screen can play different movies in one day. Selected the wrong one? Open the show, tap Wrong movie? and enter it again.",
  ],
  [
    "Extra shows",
    "For a show beyond the usual timings, open the theatre and tap Add an extra show. Pick the screen, name it, give the start time, then select the movie.",
  ],
  ["Shows that didn't run", "Open the show, select the movie, tap This show didn't run and pick the reason."],
  ["A show you missed", "Use the arrows at the top of the theatre to go back up to seven days. You can enter or correct a show until it's approved."],
  [
    "Closing the day",
    "When every show is in, open Day summary and close the day. A show time you left empty counts as nothing played. If you change a show afterwards, close the day again.",
  ],
  [
    "The cash book",
    "Every theatre has its own. The cash from each show goes in by itself. When cash goes out, such as for wages, diesel or handing it to the office, open the theatre, tap Open the cash book and add it. What's left is the cash that should be in the theatre, so count it and check. You can go back seven days.",
  ],
  [
    "The canteen",
    "Open the theatre and tap Canteen stock. There are three steps. 1, Received: type what came in. 2, Sold: type how many of each were sold. 3, Left: count and check. What's left works itself out, so change a number only if your count is different, then tap Save canteen. Puffs and other fresh food that didn't sell count as dumped. Maize, Coke boxes and other raw material go down by themselves as you sell. For something wasted, tap the item's name on step 3. If there's a bill to keep, tap Add a purchase on step 1. The canteen book is kept apart from the shows and the cash book. You can go back seven days.",
  ],
  ["New movies", "A new movie shows under Coming up. You can select it for a show from the day it opens."],
];

export default function HelpScreen() {
  const t = useT();
  const admin = useIsAdmin();
  const help = useHelp();

  return (
    <Screen>
      {admin ? null : (
        <Section footer="Stuck, or something looks wrong? Call the admin.">
          <Row
            left={<IconTile name="call-outline" />}
            title={t("Call the admin")}
            subtitle={help.phone ? [help.name, help.phone].filter(Boolean).join(" · ") : "No number has been added yet"}
            onPress={help.call}
          />
        </Section>
      )}

      <Section title={t("How to")}>
        {[...(admin ? ADMIN : MANAGER), ...BOTH].map(([title, body]) => (
          <Row key={title} title={title} subtitle={<Text style={[type.sub, { marginTop: 3, lineHeight: 19 }]}>{body}</Text>} />
        ))}
      </Section>
    </Screen>
  );
}
