import { Ionicons } from "@expo/vector-icons";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ONLINE, sumOf, type DayMovie, type DayScreen, type OnlineBy, type ParkingRates, type ShowSales, type Slot, type TicketLine, VEHICLES, type VehicleKey } from "../api";
import { Banner, Card, Split } from "../components/bits";
import { AmountsSection, countsOf, OnlineSection, ParkingSection, parkedTotal, salesProblem, TicketsSection, ticketTotal, type Amounts, type OnlineAmounts, type Parked, type TicketCount } from "../components/SalesFields";
import { StartTime } from "../components/StartTime";
import { Button, ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, count, fromDay, inr, longDate } from "../format";
import { useT } from "../i18n";
import type { ScreenProps } from "../navigation";
import { useIsAdmin } from "../support";
import { colors, font, hairline, radius, space, tabular, type } from "../theme";
import { useLoad } from "../useLoad";

const REASONS = ["No audience", "Power or projector problem", "Cancelled by the theatre", "Other reason"];

/** amounts.parking follows the vehicles, or is the one total of a show from before they were counted. */
type Draft = { tickets: TicketCount[]; amounts: Amounts; parked: Parked; online: OnlineAmounts; is3d: boolean };

const NOTHING: ShowSales = { tickets: [], canteen: 0, parking: 0, vehicles: [], other: 0, online: 0, onlineBy: { edc: 0, viben: 0, zomato: 0, other: 0 }, is3d: false };

/** What was sent before, then the theatre's other seat classes with nothing entered. */
function draftOf(sent: ShowSales | null, start: TicketLine[]): Draft {
  const named = new Set(sent?.tickets.map((l) => l.item.toLowerCase()));
  const amount = (n: number | undefined) => (n === undefined ? "" : String(Math.round(n)));
  return {
    tickets: countsOf([...(sent?.tickets ?? []), ...start.filter((l) => !named.has(l.item.toLowerCase()))]),
    amounts: { canteen: amount(sent?.canteen), parking: amount(sent?.parking), other: amount(sent?.other) },
    parked: Object.fromEntries(VEHICLES.map((v) => [v.key, amount(sent?.vehicles.find((l) => l.key === v.key)?.qty)])) as Parked,
    // Most shows use only some of these, so one with nothing stays empty.
    online: Object.fromEntries(ONLINE.map((o) => [o.key, amount(sent?.onlineBy[o.key] || undefined)])) as OnlineAmounts,
    is3d: sent?.is3d ?? false,
  };
}

/** An extra show being added. It isn't saved until they send it. */
const newExtra = (screen: DayScreen, slotKey: string, extra: { label: string; time: string }): Slot => ({
  id: null,
  screenId: screen.id,
  screenName: screen.name,
  slotKey,
  label: extra.label,
  time: extra.time,
  usualTime: null,
  timeReason: null,
  isExtra: true,
  startsLater: false,
  status: "OPEN",
  reason: null,
  note: null,
  noteBy: null,
  enteredBy: null,
  ...NOTHING,
  ...sumOf([]),
  movieId: null,
  movieName: null,
});

/** One show: the tickets sold, and one total each for canteen, parking and other income. */
export default function ShowEntryScreen({ navigation, route }: ScreenProps<"ShowEntry">) {
  const { theatreId, movieId, date, screenId, slotKey, draft: extra } = route.params;
  // Always loaded fresh, so a price the admin has just changed isn't missed.
  const { data, error, reload } = useLoad(async () => {
    const [day, start] = await Promise.all([api.day(theatreId, date), api.tickets(theatreId, movieId)]);
    return { day, start: start.tickets, rates: start.parking };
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
      // Reopening an approved show starts the form again.
      key={show.status}
      reload={reload}
      navigation={navigation}
      params={route.params}
      movie={movie}
      show={show}
      seats={screen?.seats ?? 0}
      start={data.start}
      rates={data.rates}
      multiplex={data.day.multiplex}
      otherMovies={data.day.movies.filter((m) => m.canEnter).length > 1}
    />
  );
}

function ShowForm({
  reload,
  navigation,
  params,
  movie,
  show,
  seats,
  start,
  rates: usualRates,
  multiplex,
  otherMovies,
}: {
  reload: () => Promise<void>;
  navigation: ScreenProps<"ShowEntry">["navigation"];
  params: ScreenProps<"ShowEntry">["route"]["params"];
  movie: DayMovie;
  show: Slot;
  /** The screen's seats, or 0 when they aren't set. */
  seats: number;
  start: TicketLine[];
  /** What parking costs here. */
  rates: ParkingRates;
  multiplex: boolean;
  /** Whether another movie is running, so an unsent show can be changed to it. */
  otherMovies: boolean;
}) {
  const t = useT();
  const admin = useIsAdmin();
  const insets = useSafeAreaInsets();
  const { theatreId, movieId, date, screenId, slotKey, draft: extra } = params;
  // Filled in once, so a later refresh doesn't replace what's being typed.
  const [draft, setDraft] = useState<Draft>(() =>
    show.status === "APPROVED" ? draftOf(show, []) : draftOf(show.status === "OPEN" || show.reason ? null : show, start),
  );
  const [changed, setChanged] = useState(false);
  const change = (part: Partial<Draft>) => {
    setDraft({ ...draft, ...part });
    setChanged(true);
  };
  // A show being corrected keeps the rates it was sent with.
  const rates: ParkingRates = { ...usualRates, ...Object.fromEntries(show.vehicles.map((l) => [l.key, l.rate])) };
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
    ticketTotal: ticketTotal(draft.tickets),
    canteenTotal: Number(draft.amounts.canteen),
    parkingTotal: Number(draft.amounts.parking),
    otherTotal: Number(draft.amounts.other),
  };
  const income = Math.round((totals.ticketTotal + totals.canteenTotal + totals.parkingTotal + totals.otherTotal) * 100) / 100;
  // At a multiplex, a usual show can start at another time, with a reason.
  const canMove = multiplex && !show.isExtra && !!show.usualTime;
  const newTime = canMove && pickedTime ? pickedTime : null;
  const moved = canMove && !!newTime && newTime !== show.usualTime;
  // A reason is needed when it's moved now, not for a time it was already sent with.
  const savedTime = show.status === "OPEN" ? show.usualTime : show.time;
  const needsTimeReason = moved && newTime !== savedTime && !timeReason.trim();
  const shownTime = newTime ?? show.time;

  const sold = draft.tickets.reduce((n, l) => n + Number(l.count), 0);
  const problem = needsTimeReason ? "Say why the start time changed." : salesProblem(draft.tickets, draft.amounts, draft.online);

  const base = {
    movieId,
    date,
    screenId,
    slotKey,
    ...(show.isExtra ? { label: show.label, time: show.time ?? undefined, isExtra: true } : {}),
  };
  const run = async (action: () => Promise<unknown>, then: () => unknown = navigation.goBack) => {
    setBusy(true);
    setSendError("");
    try {
      await action();
      await then();
    } catch (e) {
      setSendError(e instanceof Error ? e.message : "Could not send. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(() =>
      api.saveEntry(theatreId, {
        ...base,
        ...(newTime ? { time: newTime, ...(moved && timeReason.trim() ? { timeReason: timeReason.trim() } : {}) } : {}),
        tickets: draft.tickets.map((l) => ({ item: l.item, qty: Number(l.count) })),
        is3d: draft.is3d,
        canteen: totals.canteenTotal,
        parking: totals.parkingTotal,
        vehicles: Object.fromEntries(VEHICLES.map((v) => [v.key, Number(draft.parked[v.key])])) as Record<VehicleKey, number>,
        other: totals.otherTotal,
        onlineBy: Object.fromEntries(ONLINE.map((o) => [o.key, Number(draft.online[o.key])])) as OnlineBy,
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

        <StatusBanner show={show} finished={!movie.canEnter} admin={admin} />
        {show.startsLater && !admin && !didntRun ? (
          <Banner tone="neutral" title="This show hasn't started yet" body="Enter its figures once it's over." />
        ) : null}
        {admin && show.id && !didntRun ? (
          <Decide
            show={show}
            busy={busy}
            changed={changed}
            error={sendError}
            onApprove={() => run(() => api.decide("approve", show.id!))}
            onSendBack={(note) => run(() => api.decide("send_back", show.id!, note))}
            onReopen={() => run(() => api.decide("reopen", show.id!), reload)}
          />
        ) : null}

        {didntRun ? (
          <>
            <Section title={t("Why didn't it run?")} footer={admin ? undefined : "The admin sees the reason with this show."}>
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
                title={admin ? t("Save show") : t("Send to admin")}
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

            <TicketsSection
              title={seats ? `${t("Tickets")} · ${t("{n} seats", { n: count(seats) })}` : t("Tickets")}
              lines={draft.tickets}
              locked={locked}
              onChange={(tickets) => change({ tickets })}
            />
            {seats && sold > seats ? (
              <Text style={styles.warn}>{`That's ${count(sold)} tickets for ${count(seats)} seats. Check the numbers.`}</Text>
            ) : null}
            {locked && !draft.is3d ? null : (
              <Section>
                <Row
                  title={t("3D show")}
                  subtitle="GST is 18% on every 3D ticket"
                  right={
                    <Switch
                      value={draft.is3d}
                      onValueChange={(is3d) => change({ is3d })}
                      disabled={locked}
                      trackColor={{ true: colors.accent, false: colors.lineStrong }}
                      thumbColor={colors.surface}
                      accessibilityLabel={t("3D show")}
                      {...(Platform.OS === "web" ? ({ activeThumbColor: colors.surface } as object) : {})}
                    />
                  }
                />
              </Section>
            )}
            <ParkingSection
              parked={draft.parked}
              rates={rates}
              total={totals.parkingTotal}
              locked={locked}
              onChange={(parked) => change({ parked, amounts: { ...draft.amounts, parking: String(parkedTotal(parked, rates)) } })}
            />
            <AmountsSection amounts={draft.amounts} locked={locked} onChange={(amounts) => change({ amounts })} />
            {locked ? null : <Text style={styles.intro}>Type each one&apos;s total for this show, in whole rupees. Leave it empty if there was none.</Text>}
            <OnlineSection online={draft.online} collected={income} locked={locked} onChange={(online) => change({ online })} />
            {locked ? null : <Text style={styles.intro}>Of everything this show collected, type how much came each way. Leave it empty if there was none. The rest is counted as cash.</Text>}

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
                  title={
                    admin
                      ? show.status === "OPEN"
                        ? t("Save show")
                        : t("Save changes")
                      : show.status === "SENT_BACK"
                        ? t("Resubmit show")
                        : show.status === "SUBMITTED"
                          ? t("Send correction")
                          : t("Send to admin")
                  }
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

/** What has been decided about this show, or why it can't be changed. */
function StatusBanner({ show, finished, admin }: { show: Slot; finished: boolean; admin: boolean }) {
  const t = useT();
  const by = show.enteredBy ? `Entered by ${show.enteredBy}. ` : "";
  if (show.status === "APPROVED") {
    return <Banner tone="success" title={t("Approved")} body={show.reason ? `This show didn't run: ${show.reason}` : "These figures are final, so they can't be changed."} />;
  }
  if (show.status === "SENT_BACK") {
    return <Banner tone="danger" title={show.noteBy ? `${t("Admin's note")}: ${show.noteBy}` : t("Admin's note")} body={show.note ?? "Check this show."} />;
  }
  if (admin && show.status !== "OPEN") {
    return <Banner tone="info" title={t("Waiting for approval")} body={`${by}${show.reason ? `It didn't run: ${show.reason}` : ""}`.trim() || undefined} />;
  }
  if (finished) return <Banner tone="neutral" title={t("Locked")} body="This movie has finished, so its shows can't be changed." />;
  if (show.status === "SUBMITTED") {
    return <Banner tone="info" title={t("Entered")} body="Waiting for the admin. You can still correct it until it's approved." />;
  }
  if (show.status === "DID_NOT_RUN") {
    return <Banner tone="neutral" title={t("Didn't run")} body={`Reason: ${show.reason}. If it did run after all, enter what was sold below.`} />;
  }
  return null;
}

/** An admin's buttons for a show that was sent: approve it, send it back, or reopen an approved one. */
function Decide({
  show,
  busy,
  changed,
  error,
  onApprove,
  onSendBack,
  onReopen,
}: {
  show: Slot;
  busy: boolean;
  /** The numbers below were changed and not saved, so approving would lose them. */
  changed: boolean;
  error: string;
  onApprove: () => void;
  onSendBack: (note: string) => void;
  onReopen: () => void;
}) {
  const t = useT();
  const [note, setNote] = useState<string | null>(null);
  if (show.status === "SENT_BACK") return null;
  if (show.status === "APPROVED") {
    return (
      <View style={styles.decide}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title={t("Reopen to change it")} variant="plain" onPress={onReopen} loading={busy} />
      </View>
    );
  }
  if (note !== null) {
    return (
      <View style={styles.decide}>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="What should the manager correct?"
          placeholderTextColor={colors.faint}
          maxLength={300}
          style={styles.input}
          accessibilityLabel="What should the manager correct?"
          autoFocus
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pair>
          <Button title={t("Cancel")} variant="plain" onPress={() => setNote(null)} disabled={busy} />
          <Button title={t("Send back")} onPress={() => onSendBack(note.trim())} loading={busy} disabled={!note.trim()} />
        </Pair>
      </View>
    );
  }
  return (
    <View style={styles.decide}>
      <Pair>
        <Button title={t("Send back")} variant="plain" onPress={() => setNote("")} disabled={busy || changed} />
        <Button title={t("Approve")} onPress={onApprove} disabled={busy || changed} />
      </Pair>
      {changed ? <Text style={styles.hint}>Save your changes below first, then approve.</Text> : null}
    </View>
  );
}

const Pair = ({ children }: { children: ReactNode[] }) => (
  <View style={{ flexDirection: "row", gap: space(2) }}>
    {children.map((child, i) => (
      <View key={i} style={{ flex: 1 }}>
        {child}
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  head: { paddingHorizontal: space(4), paddingTop: space(4) },
  intro: { ...type.sub, marginHorizontal: space(4), marginTop: space(2), lineHeight: 19 },
  warn: { ...type.sub, color: colors.danger, marginHorizontal: space(4), marginTop: space(2), lineHeight: 19 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  total: { ...type.largeTitle, fontSize: 26, letterSpacing: -0.65, color: colors.accentText },
  divider: { height: hairline, backgroundColor: colors.separator },
  decide: { marginHorizontal: space(4), marginTop: space(3), gap: space(2) },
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
