import { bookedHere, listBookings, movieRuns } from "@/backend/bookings";
import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { dayName, getMovie } from "@/backend/movies";
import { getSetup, getTheatre } from "@/backend/theatres";
import { shareOf, weekOf } from "@/shared/deals";
import { NOTHING_SOLD, showTotals, ticketsSold } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { salesOf, SHOW, SHOW_FROM, slotId, totalsOf, type ShowRow, type ShowStatus } from "./common";
import { startingTicketsAt } from "./save";

// One movie at one theatre on one day, as an admin sees it on opening a theatre in the daily report:
// every show time, what was entered for the movie, and how the day's money is shared.

/** NONE: nothing entered for the movie. WAITING: shows to approve. */
export type DayStatus = "NONE" | "WAITING" | "SENT_BACK" | "APPROVED";

const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const rupees = (n: number) => `₹${money.format(n)}`;

export async function theatreDay(movieId: string, theatreId: string, day: string) {
  const date = isoDate(day);
  const today = todayInIndia();
  const [movie, theatre] = await Promise.all([getMovie(movieId), getTheatre(theatreId)]);
  const [setup, runs, entered, closed, managers, bookings] = await Promise.all([
    getSetup(theatreId),
    movieRuns(movieId),
    query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.theatre_id = $1 AND s.date = $2`, [theatreId, date]),
    query<{ closed_at: Date; closed_by: string | null }>("SELECT closed_at, closed_by FROM exhibitor_days WHERE theatre_id = $1 AND date = $2", [
      theatreId,
      date,
    ]),
    query<{ name: string | null; phone: string | null }>(
      `SELECT r.name, r.phone FROM managers r
        WHERE r.status = 'approved' AND r.id IN (SELECT manager_id FROM manager_theatres WHERE theatre_id = $1) ORDER BY r.name`,
      [theatreId]
    ),
    listBookings({ movieId }),
  ]);

  const usual = new Map(setup.timings.map((t) => [t.key, t.time]));
  const shows = entered.map((r) => {
    const sales = salesOf(r);
    const mine = r.movie_id === movieId;
    return {
      id: r.id,
      screenId: r.screen_id,
      screenName: r.screen_name,
      slotKey: r.slot_key,
      label: r.label,
      time: r.time,
      usualTime: r.is_extra ? null : (usual.get(r.slot_key) ?? null),
      timeReason: r.time_reason,
      isExtra: r.is_extra,
      /** A show time this movie didn't play, because another one did. */
      otherMovie: mine ? null : (r.movie_name ?? "another movie"),
      status: r.status as ShowStatus,
      reason: r.reason,
      note: r.note,
      enteredBy: r.entered_by,
      decidedBy: r.decider || r.decided_by,
      seats: r.seats,
      audience: ticketsSold(sales.tickets),
      // Another movie's money isn't this report's business.
      ...(mine ? sales : NOTHING_SOLD),
      ...showTotals(mine ? sales : NOTHING_SOLD),
    };
  });
  type Slot = (typeof shows)[number];
  const taken = new Set(shows.map((s) => slotId(s.screenId, s.slotKey)));
  const empty: Slot[] = theatre.screens.flatMap((screen) =>
    setup.timings
      .filter((t) => !taken.has(slotId(screen.id, t.key)))
      .map((t) => ({
        id: "",
        screenId: screen.id,
        screenName: screen.name,
        slotKey: t.key,
        label: t.label,
        time: t.time,
        usualTime: t.time,
        timeReason: null,
        isExtra: false,
        otherMovie: null,
        status: "OPEN" as ShowStatus,
        reason: null,
        note: null,
        enteredBy: null,
        decidedBy: null,
        seats: screen.seats,
        audience: 0,
        ...NOTHING_SOLD,
        ...showTotals(NOTHING_SOLD),
      }))
  );
  const order = new Map(theatre.screens.map((s, i) => [s.id, i]));
  const slots = [...shows, ...empty].sort(
    (a, b) => (order.get(a.screenId) ?? 99) - (order.get(b.screenId) ?? 99) || (a.time ?? "99").localeCompare(b.time ?? "99")
  );

  const mine = shows.filter((s) => !s.otherMovie);
  const status: DayStatus = !mine.length
    ? "NONE"
    : mine.some((s) => s.status === "SENT_BACK")
      ? "SENT_BACK"
      : mine.some((s) => s.status === "SUBMITTED" || s.status === "DID_NOT_RUN")
        ? "WAITING"
        : "APPROVED";

  // Why shows can't be entered, if they can't. A show already entered stays open to corrections.
  const why =
    theatre.removed
      ? "This theatre has been deleted, so its shows can't be changed."
      : date > today
        ? "This day hasn't come yet."
        : movie.status === "finished"
          ? "This movie has finished, so its shows can't be entered."
          : movie.status === "setting_up" || (!!movie.releaseOn && movie.releaseOn > date)
            ? "This movie hadn't opened on this day."
            : !theatre.screens.length
              ? "This theatre has no screens. Add them in Theatres first."
              : !mine.length && !bookedHere(runs, movieId, theatreId, date)
                ? "This movie isn't booked at this theatre on this day."
                : null;

  const ran = mine.filter((s) => !s.reason);
  const sums = totalsOf(mine);
  const figures = mine.length
    ? {
        shows: ran.length,
        audience: ran.reduce((n, s) => n + s.audience, 0),
        seats: ran.reduce((n, s) => n + s.seats, 0),
        gross: sums.ticketTotal,
        gst: sums.ticketGst,
        /** The maintenance charge, before its GST. */
        mc: round2(sums.ticketTotal - sums.ticketGst - sums.ticketNett),
        nett: sums.ticketNett,
        canteen: sums.canteenTotal,
        parking: sums.parkingTotal,
        other: sums.otherTotal,
        collected: sums.income,
      }
    : null;

  // The booking for this theatre that covers the day, and what it gives the distributor of the day's nett.
  const booking = bookings.find((b) => b.theatreId === theatreId && b.startsOn <= date && (!b.endsOn || b.endsOn >= date));
  const deal = booking ? dealFor(booking, date, figures?.nett ?? 0) : null;

  return {
    date,
    today,
    dayName: dayName(date, movie.releaseOn),
    movie: { id: movie.id, name: movie.name, status: movie.status },
    theatre: { id: theatre.id, name: theatre.name, centre: theatre.centre, district: theatre.district, type: theatre.type },
    /** Who enters this theatre's shows on the phone. */
    managers: managers.map((p) => ({ name: p.name ?? "", phone: p.phone ?? "" })),
    closedAt: closed[0]?.closed_at.toISOString() ?? null,
    closedBy: closed[0]?.closed_by ?? null,
    status,
    /** Why shows can't be entered, or null when they can. */
    why,
    screens: theatre.screens,
    shows: slots,
    /** The seat classes a new show starts with, at this theatre's prices. */
    starting: why ? [] : await startingTicketsAt(theatreId, movieId),
    /** The maintenance charge in each of its tickets. */
    mc: theatre.mc,
    figures,
    /** Null when the movie has no booking here that day. */
    deal,
  };
}
export type TheatreDay = Awaited<ReturnType<typeof theatreDay>>;

type Booked = Awaited<ReturnType<typeof listBookings>>[number];

/** How one day's nett is shared under the booking: the distributor's film hire and what the theatre keeps. */
function dealFor(b: Booked, date: string, nett: number) {
  const t = b.terms;
  const week = weekOf(b.startsOn, date);
  let hire = 0;
  let basis = "";
  if (t.kind === "share") {
    const pct = shareOf(t, week);
    hire = round2((nett * pct) / 100);
    basis = `${pct}% of nett in week ${week}${t.guarantee ? `. The run has a minimum guarantee of ${rupees(t.guarantee)}` : ""}`;
  } else if (t.kind === "rent") {
    const rent = round2(t.rentPer === "day" ? t.rent : t.rent / 7);
    hire = round2(nett - rent);
    basis = `Nett less the theatre's rent of ${rupees(rent)} for the day${t.rentPer === "week" ? ` (${rupees(t.rent)} a week ÷ 7)` : ""}`;
  } else {
    basis = `A fixed hire of ${rupees(t.fixed)} for the whole run, so the day's nett stays with the theatre`;
  }
  return {
    bookingId: b.id,
    distributor: b.distributorName,
    text: b.termsText,
    kind: t.kind,
    week,
    basis,
    /** The distributor's film hire for the day, before its GST. */
    hire,
    gstRate: t.gstRate,
    hireGst: round2((hire * t.gstRate) / 100),
    /** What the theatre keeps of the nett. */
    kept: round2(nett - hire),
  };
}
