import { Ionicons } from "@expo/vector-icons";
import { useLayoutEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, sumOf, type DayMovie, type DayScreen, type ItemLine, type ParkingLine, type ShowLines, type Slot } from "../api";
import { Banner, Card, Split } from "../components/bits";
import { type Line, lineProblem, LineSection, numberOf, textOf, totalOf } from "../components/LineSection";
import { StartTime } from "../components/StartTime";
import { Button, ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, count, fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { colors, font, hairline, radius, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const REASONS = ["No audience", "Power or projector problem", "Cancelled by the theatre", "Other reason"];

type Draft = { tickets: Line[]; canteen: Line[]; parking: Line[]; other: Line[] };

const itemLine = (l: ItemLine): Line => ({ name: l.item, price: textOf(l.price), count: textOf(l.qty), spaces: null });
const parkingLine = (l: ParkingLine): Line => ({ name: l.type, price: textOf(l.rate), count: textOf(l.vehicles), spaces: l.slots });

/** What was sent before, then the rest of the theatre's list with nothing entered. */
function draftOf(sent: ShowLines | null, start: ShowLines): Draft {
  const join = (mine: Line[], rest: Line[]) => {
    const named = new Set(mine.map((l) => l.name.toLowerCase()));
    return [...mine, ...rest.filter((l) => !named.has(l.name.toLowerCase()))];
  };
  return {
    tickets: join(sent?.tickets.map(itemLine) ?? [], start.tickets.map(itemLine)),
    canteen: join(sent?.canteen.map(itemLine) ?? [], start.canteen.map(itemLine)),
    parking: join(sent?.parking.map(parkingLine) ?? [], start.parking.map(parkingLine)),
    other: join(sent?.other.map(itemLine) ?? [], start.other.map(itemLine)),
  };
}

const NOTHING: ShowLines = { tickets: [], canteen: [], parking: [], other: [] };

/** An extra show the rep is adding. It isn't saved until they send it. */
const newExtra = (screen: DayScreen, slotKey: string, extra: { label: string; time: string }): Slot => ({
  screenId: screen.id,
  screenName: screen.name,
  slotKey,
  label: extra.label,
  time: extra.time,
  usualTime: null,
  timeReason: null,
  isExtra: true,
  status: "OPEN",
  reason: null,
  note: null,
  noteBy: null,
  ...NOTHING,
  ...sumOf([]),
  movieId: null,
  movieName: null,
});

/** One show: its tickets, canteen, parking and anything else sold, at the prices charged. */
export default function ShowEntryScreen({ navigation, route }: ScreenProps<"ShowEntry">) {
  const { theatreId, movieId, date, screenId, slotKey, draft: extra } = route.params;
  // Always loaded fresh, so a price the office has just changed isn't missed.
  const { data, error, reload } = useLoad(async () => {
    const [day, start] = await Promise.all([api.day(theatreId, date), api.lines(theatreId, movieId)]);
    return { day, start };
  });

  const movie = data?.day.movies.find((m) => m.id === movieId);
  const screen = data?.day.screens.find((x) => x.id === screenId);
  const slot = screen?.shows.find((x) => x.slotKey === slotKey);
  const show = slot ?? (extra && screen ? newExtra(screen, slotKey, extra) : undefined);
  const title = show?.label;

  useLayoutEffect(() => {
    if (title) navigation.setOptions({ title });
  }, [title, navigation]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const taken = !!show?.movieId && show.movieId !== movieId;
  if (!movie || !show || taken) {
    return (
      <ErrorState
        message={taken ? `This show is already entered for ${show.movieName ?? "another movie"}.` : "This show isn't open any more."}
        onRetry={reload}
      />
    );
  }
  return (
    <ShowForm
      navigation={navigation}
      params={route.params}
      movie={movie}
      show={show}
      seats={screen?.seats ?? 0}
      start={data.start}
      multiplex={data.day.multiplex}
      otherMovies={data.day.movies.filter((m) => m.canEnter).length > 1}
    />
  );
}

function ShowForm({
  navigation,
  params,
  movie,
  show,
  seats,
  start,
  multiplex,
  otherMovies,
}: {
  navigation: ScreenProps<"ShowEntry">["navigation"];
  params: ScreenProps<"ShowEntry">["route"]["params"];
  movie: DayMovie;
  show: Slot;
  /** The screen's seats, or 0 when the office hasn't set them. */
  seats: number;
  start: ShowLines;
  multiplex: boolean;
  /** Whether another movie is running, so an unsent show can be changed to it. */
  otherMovies: boolean;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { theatreId, movieId, date, screenId, slotKey, draft: extra } = params;
  // Filled in once, so a later refresh doesn't replace what the rep is typing.
  const [draft, setDraft] = useState<Draft>(() =>
    show.status === "APPROVED" ? draftOf(show, NOTHING) : draftOf(show.status === "OPEN" || show.reason ? null : show, start),
  );
  const [didntRun, setDidntRun] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState("");
  const [askClear, setAskClear] = useState(false);
  // A multiplex show's start time: the one it was sent with; for a new show, the time it was moved
  // to on the movie's latest day here, such as for a long movie; else the usual time.
  const [before] = useState(() =>
    show.status === "OPEN" && show.usualTime ? movie.movedTimes.find((x) => x.screenId === screenId && x.slotKey === slotKey) : undefined,
  );
  const [pickedTime, setPickedTime] = useState(before?.time ?? show.time ?? "");
  const [timeReason, setTimeReason] = useState(before?.reason ?? show.timeReason ?? "");
  const [timeFrom, setTimeFrom] = useState<string | null>(before?.date ?? null);
  const [timeOpen, setTimeOpen] = useState(false);

  const locked = show.status === "APPROVED" || !movie.canEnter;
  const totals = {
    ticketTotal: totalOf(draft.tickets),
    canteenTotal: totalOf(draft.canteen),
    parkingTotal: totalOf(draft.parking),
    otherTotal: totalOf(draft.other),
  };
  const income = Math.round((totals.ticketTotal + totals.canteenTotal + totals.parkingTotal + totals.otherTotal) * 100) / 100;
  // At a multiplex, a usual show can start at another time, with a reason.
  const canMove = multiplex && !show.isExtra && !!show.usualTime;
  const newTime = canMove && pickedTime ? pickedTime : null;
  const moved = canMove && !!newTime && newTime !== show.usualTime;
  // A reason is needed when the rep moves it, not for a time it was already sent with.
  const savedTime = show.status === "OPEN" ? show.usualTime : show.time;
  const needsTimeReason = moved && newTime !== savedTime && !timeReason.trim();
  const shownTime = newTime ?? show.time;

  const sold = draft.tickets.reduce((n, l) => n + (numberOf(l.count) ?? 0), 0);
  const all = [...draft.tickets, ...draft.canteen, ...draft.parking, ...draft.other];
  const problem = needsTimeReason
    ? "Say why the start time changed."
    : (lineProblem(all) ??
      // Film hire is worked out from the tickets, so they can't be left out by mistake.
      (draft.tickets.length && !draft.tickets.some((l) => l.count !== "")
        ? "Enter the tickets sold. Put 0 if none were."
        : all.some((l) => l.count !== "")
          ? null
          : "Enter what was sold. Put 0 if nothing was."));

  const base = {
    movieId,
    date,
    screenId,
    slotKey,
    ...(show.isExtra ? { label: show.label, time: show.time ?? undefined, isExtra: true } : {}),
  };
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setSendError("");
    try {
      await action();
      navigation.goBack();
    } catch (e) {
      setSendError(e instanceof Error ? e.message : "Could not send. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const items = (lines: Line[]): ItemLine[] => lines.map((l) => ({ item: l.name, price: numberOf(l.price), qty: numberOf(l.count) }));
  const send = () =>
    run(() =>
      api.saveEntry(theatreId, {
        ...base,
        ...(newTime ? { time: newTime, ...(moved && timeReason.trim() ? { timeReason: timeReason.trim() } : {}) } : {}),
        tickets: items(draft.tickets),
        canteen: items(draft.canteen),
        parking: draft.parking.map((l) => ({ type: l.name, rate: numberOf(l.price), vehicles: numberOf(l.count), slots: l.spaces })),
        other: items(draft.other),
      }),
    );
  const finalReason = reason === "Other reason" ? otherReason.trim() : reason;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space(10) }} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Text style={type.title}>{movie.name}</Text>
          <Text style={[type.sub, { marginTop: space(1) }]}>
            {[show.screenName, shownTime ? clock(shownTime) : null, movie.dayName].filter(Boolean).join(" · ")}
          </Text>
          <Text style={type.sub}>{longDate(fromDay(date))}</Text>
        </View>

        <StatusBanner show={show} finished={!movie.canEnter} />

        {didntRun ? (
          <>
            <Section title={t("Why didn't it run?")} footer="The office sees the reason with this show.">
              {REASONS.map((r) => (
                <Row
                  key={r}
                  title={t(r)}
                  onPress={() => setReason(r)}
                  chevron={false}
                  right={
                    <Ionicons
                      name={reason === r ? "radio-button-on" : "radio-button-off"}
                      size={20}
                      color={reason === r ? colors.accent : colors.lineStrong}
                    />
                  }
                />
              ))}
            </Section>
            {reason === "Other reason" ? (
              <View style={{ marginHorizontal: space(4), marginTop: space(3) }}>
                <TextInput
                  value={otherReason}
                  onChangeText={setOtherReason}
                  placeholder="What happened?"
                  placeholderTextColor={colors.faint}
                  maxLength={200}
                  style={styles.input}
                  accessibilityLabel={t("Why didn't it run?")}
                  autoFocus
                />
              </View>
            ) : null}
            <View style={styles.actions}>
              {sendError ? <Text style={styles.error}>{sendError}</Text> : null}
              <Button
                title={t("Send to office")}
                onPress={() => run(() => api.saveEntry(theatreId, { ...base, didNotRun: finalReason ?? "" }))}
                loading={busy}
                disabled={!finalReason}
              />
              <Button title={t("Back")} variant="plain" onPress={() => setDidntRun(false)} disabled={busy} />
            </View>
          </>
        ) : (
          <>
            {canMove ? (
              <StartTime
                locked={locked}
                usualTime={show.usualTime as string}
                time={newTime ?? (show.usualTime as string)}
                moved={moved}
                from={timeFrom}
                open={timeOpen}
                reason={timeReason}
                onOpen={() => setTimeOpen(true)}
                onTime={setPickedTime}
                onReason={setTimeReason}
                onUsual={() => {
                  setPickedTime(show.usualTime as string);
                  setTimeReason("");
                  setTimeFrom(null);
                  setTimeOpen(false);
                }}
              />
            ) : null}

            {locked ? null : (
              <Text style={styles.intro}>Prices start at the latest ones. Change any that were different for this show.</Text>
            )}
            <LineSection
              title={seats ? `${t("Tickets")} · ${t("{n} seats", { n: count(seats) })}` : t("Tickets")}
              priceLabel={`${t("Price")} ₹`}
              countLabel={t("Sold")}
              addLabel={t("Add a seat class")}
              namePlaceholder="Seat class"
              empty="No seat classes here."
              lines={draft.tickets}
              locked={locked}
              onChange={(tickets) => setDraft({ ...draft, tickets })}
            />
            {seats && sold > seats ? (
              <Text style={styles.warn}>{`That's ${count(sold)} tickets for ${count(seats)} seats. Check the numbers.`}</Text>
            ) : null}
            <LineSection
              title={t("Canteen")}
              priceLabel={`${t("Price")} ₹`}
              countLabel={t("Sold")}
              addLabel={t("Add an item")}
              namePlaceholder="Item name"
              empty="No canteen items here."
              lines={draft.canteen}
              locked={locked}
              onChange={(canteen) => setDraft({ ...draft, canteen })}
            />
            <LineSection
              title={t("Parking")}
              priceLabel={`${t("Price")} ₹`}
              countLabel={t("Vehicles")}
              addLabel={t("Add a vehicle type")}
              namePlaceholder="Vehicle type"
              empty="No parking here."
              lines={draft.parking}
              locked={locked}
              onChange={(parking) => setDraft({ ...draft, parking })}
            />
            <LineSection
              title={t("Other income")}
              priceLabel={`${t("Price")} ₹`}
              countLabel={t("Number")}
              addLabel={t("Add other income")}
              namePlaceholder="What it was for"
              empty="Nothing else charged for."
              lines={draft.other}
              locked={locked}
              onChange={(other) => setDraft({ ...draft, other })}
            />

            <Card>
              <View style={styles.totalRow}>
                <Text style={type.strong}>{t("Show collection")}</Text>
                <Text style={[styles.total, tabular]}>{inr(income)}</Text>
              </View>
              <View style={styles.divider} />
              <Split totals={totals} />
            </Card>

            {locked ? null : (
              <View style={styles.actions}>
                {problem ? <Text style={styles.hint}>{problem}</Text> : null}
                {sendError ? <Text style={styles.error}>{sendError}</Text> : null}
                <Button
                  title={show.status === "SENT_BACK" ? t("Resubmit show") : show.status === "SUBMITTED" ? t("Send correction") : t("Send to office")}
                  onPress={send}
                  loading={busy && !askClear}
                  disabled={!!problem || busy}
                />
                <Button title={t("This show didn't run")} variant="plain" onPress={() => setDidntRun(true)} disabled={busy} />
                {show.status === "OPEN" ? (
                  // With only one movie running there's nothing to change it to.
                  otherMovies ? (
                    <Button
                      title={t("Change the movie")}
                      variant="plain"
                      onPress={() => navigation.replace("PickMovie", { theatreId, date, screenId, slotKey, draft: extra })}
                      disabled={busy}
                    />
                  ) : null
                ) : askClear ? (
                  <>
                    <Text style={styles.hint}>This removes {movie.name} from this show, so you can enter it again under the right movie.</Text>
                    <Button
                      title={t("Clear this show")}
                      onPress={() => run(() => api.removeEntry(theatreId, { movieId, date, screenId, slotKey }))}
                      loading={busy}
                    />
                    <Button title={t("Back")} variant="plain" onPress={() => setAskClear(false)} disabled={busy} />
                  </>
                ) : (
                  <Button title={t("Wrong movie?")} variant="plain" onPress={() => setAskClear(true)} disabled={busy} />
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** What the office has done with this show, or why it can't be changed. */
function StatusBanner({ show, finished }: { show: Slot; finished: boolean }) {
  const t = useT();
  if (show.status === "APPROVED") {
    return <Banner tone="success" title={t("Approved")} body={show.reason ? `This show didn't run: ${show.reason}` : "The office has accepted these figures, so they can't be changed."} />;
  }
  if (finished) return <Banner tone="neutral" title={t("Locked")} body="This movie has finished, so its shows can't be changed." />;
  if (show.status === "SENT_BACK") {
    return <Banner tone="danger" title={show.noteBy ? `${t("Office note")}: ${show.noteBy}` : t("Office note")} body={show.note ?? "The office wants you to check this show."} />;
  }
  if (show.status === "SUBMITTED") {
    return <Banner tone="info" title={t("Entered")} body="Waiting for the office. You can still correct it until it's approved." />;
  }
  if (show.status === "DID_NOT_RUN") {
    return <Banner tone="neutral" title={t("Didn't run")} body={`Reason: ${show.reason}. If it did run after all, enter what was sold below.`} />;
  }
  return null;
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: space(4), paddingTop: space(4) },
  intro: { ...type.sub, marginHorizontal: space(4), marginTop: space(4), lineHeight: 19 },
  warn: { ...type.sub, color: colors.danger, marginHorizontal: space(4), marginTop: space(2), lineHeight: 19 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  total: { ...type.largeTitle, fontSize: 26, letterSpacing: -0.65, color: colors.accentText },
  divider: { height: hairline, backgroundColor: colors.separator },
  actions: { marginHorizontal: space(4), marginTop: space(5), gap: space(2) },
  hint: { ...type.sub, textAlign: "center", lineHeight: 19 },
  error: { ...type.sub, color: colors.danger, textAlign: "center", lineHeight: 19 },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 14,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
});
