import crypto from "crypto";
import { bookedHere, movieRuns } from "@/backend/bookings";
import { startsLater, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isClock, isoDate, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { getMovie, type MovieInfo } from "@/backend/movies";
import { getMoviePrices, getSetup, openTheatre, type TheatreInfo } from "@/backend/theatres";
import { AMOUNTS, NOTHING_SOLD, readAmount, readOnline, readTickets, showTotals, startingTickets, type ShowSales, type TicketLine } from "@/shared/lines";
import { ONE_SHOW, salesOf, SHOW, SHOW_FROM, type ShowRow } from "./common";

// Saving and clearing a show, whoever does it: a manager for their theatre, or an admin.

/** Who enters the show. managerId is null for an admin. */
export type Enterer = { managerId: string | null; name: string };

/** An admin's name as it's kept on a show they enter. */
export const adminName = (name: string) => (name && name !== "Admin" ? `${name} (admin)` : "Admin");

/** A movie still being set up, or whose release is after this day. */
export const opensLater = (m: MovieInfo, date: string) => m.status === "setting_up" || (!!m.releaseOn && m.releaseOn > date);

/** The seat classes a new show of this movie starts with at a theatre, at the admin's prices. */
export async function startingTicketsAt(theatreId: string, movieId: string): Promise<TicketLine[]> {
  await getMovie(movieId);
  const [setup, here, everywhere] = await Promise.all([getSetup(theatreId), getMoviePrices(movieId, theatreId), getMoviePrices(movieId, "")]);
  return startingTickets({ theatre: setup.prices, movieHere: here.prices, movieEverywhere: everywhere.prices });
}

/** The prices to charge a show at: those it was entered with, else today's. */
async function pricesFor(theatreId: string, movieId: string, saved: TicketLine[]) {
  const today = await startingTicketsAt(theatreId, movieId);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return [
    ...saved.map((l) => ({ item: l.item, price: l.price ?? today.find((t) => same(t.item, l.item))?.price ?? null })),
    ...today.filter((t) => !saved.some((l) => same(l.item, t.item))),
  ];
}

/** What a show sold, as typed. Prices only change when an admin sends them from the website. */
function readSales(body: Record<string, unknown>, kept: Pick<ShowSales, "is3d" | "mc" | "online">, prices?: { item: string; price: number | null }[]): ShowSales {
  const tickets = readTickets(body.tickets, prices);
  if (!tickets.ok) throw new Problem(tickets.error);
  const sales: ShowSales = {
    ...NOTHING_SOLD,
    tickets: tickets.value,
    // An older phone app doesn't send it.
    is3d: typeof body.is3d === "boolean" ? body.is3d : kept.is3d,
    mc: kept.mc,
  };
  for (const { key, title } of AMOUNTS) {
    const amount = readAmount(body[key], title);
    if (!amount.ok) throw new Problem(amount.error);
    sales[key] = amount.value;
  }
  // An older phone app doesn't send this either, so what was saved stays, as far as the show still collected it.
  const { income } = showTotals(sales);
  const online = readOnline(body.online ?? Math.min(kept.online, Math.floor(income)), income);
  if (!online.ok) throw new Problem(online.error);
  return { ...sales, online: online.value };
}

/**
 * Saves a show: what it sold, or why it didn't run. The server works out every total.
 * Sent from the phone, only the number of tickets is read; ownPrices is for an admin on the website.
 */
export async function saveShow(theatreId: string, who: Enterer, body: Record<string, unknown>, ownPrices = false) {
  const theatre: TheatreInfo = await openTheatre(theatreId);
  const date = isoDate(body.date);
  if (date > todayInIndia()) throw new Problem("You can't enter a show for a day that hasn't come yet.");
  const screen = theatre.screens.find((s) => s.id === body.screenId);
  if (!screen) throw new Problem("Choose a screen at this theatre.");
  const movie = await getMovie(String(body.movieId ?? ""));
  if (movie.status === "finished") throw new Problem("This movie has finished, so its shows can't be entered.");
  if (opensLater(movie, date)) throw new Problem("This movie hadn't opened on that day.");
  if (!bookedHere(await movieRuns(movie.id), movie.id, theatreId, date)) {
    const entered = await query("SELECT 1 FROM exhibitor_shows WHERE theatre_id = $1 AND movie_id = $2 AND date = $3 LIMIT 1", [
      theatreId,
      movie.id,
      date,
    ]);
    if (!entered.length) {
      throw new Problem(`This movie isn't booked at this theatre on that day. ${who.managerId ? "Ask the admin to check the booking." : "Check its booking."}`);
    }
  }

  const setup = await getSetup(theatreId);
  const slotKey = words(body.slotKey, 60);
  const usual = setup.timings.find((t) => t.key === slotKey);
  const slot = [theatreId, screen.id, date, slotKey];
  const [saved] = await query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE ${ONE_SHOW}`, slot);
  const isExtra = saved ? saved.is_extra : !usual;
  if (!saved && !usual && !(body.isExtra === true && /^extra-[a-z0-9]{1,40}$/.test(slotKey))) {
    throw new Problem("That show time isn't at this theatre any more. Go back and choose again.");
  }

  let label = saved?.label ?? usual?.label ?? "";
  let time = saved?.time ?? usual?.time ?? null;
  let timeReason = saved?.time_reason ?? null;
  if (isExtra && !saved) {
    label = words(body.label, 60);
    if (!label) throw new Problem("Give the extra show a name.");
    if (!isClock(body.time)) throw new Problem("Set the extra show's start time.");
    time = body.time;
  } else if (!isExtra && body.time !== undefined && body.time !== time) {
    if (!isClock(body.time)) throw new Problem("Set the start time.");
    if (theatre.type !== "multiplex") throw new Problem("Only a multiplex can move a usual show's start time.");
    time = body.time;
    timeReason = null;
  }
  if (usual && !isExtra) {
    timeReason = time === usual.time ? null : words(body.timeReason, 200) || timeReason;
    // A show already sent keeps its time, even if the usual one has changed since.
    if (time !== usual.time && !timeReason && time !== saved?.time) throw new Problem("Say why the start time changed.");
  }

  const didNotRun = body.didNotRun === undefined ? null : words(body.didNotRun, 200);
  if (didNotRun === "") throw new Problem("Say why the show didn't run.");
  // Its figures are for after the show. One that won't run can be said early.
  if (who.managerId && didNotRun === null && startsLater(date, time)) {
    throw new Problem("This show hasn't started yet. Send it once it's over.");
  }
  let sales = NOTHING_SOLD;
  if (didNotRun === null) {
    // A show being corrected keeps the prices and maintenance charge it was entered with.
    const before = saved?.movie_id === movie.id && !saved.reason ? salesOf(saved) : null;
    const kept = before ?? { is3d: false, mc: theatre.mc, online: 0 };
    sales = readSales(body, kept, ownPrices ? undefined : await pricesFor(theatreId, movie.id, before?.tickets ?? []));
  }
  const totals = showTotals(sales);

  // The table holds one movie per show time, so two phones can't both take it.
  const done = await query(
    `INSERT INTO exhibitor_shows (id, theatre_id, screen_id, screen_name, date, slot_key, movie_id, label, time, time_reason,
       is_extra, status, canteen_total, parking_total, other_total, reason, manager_id, entered_by,
       tickets, ticket_total, ticket_gst, seats, is_3d, mc, ticket_nett, online_total)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
     ON CONFLICT (theatre_id, screen_id, date, slot_key) DO UPDATE SET
       screen_name = EXCLUDED.screen_name, time = EXCLUDED.time, time_reason = EXCLUDED.time_reason, status = EXCLUDED.status,
       tickets = EXCLUDED.tickets, ticket_total = EXCLUDED.ticket_total, ticket_gst = EXCLUDED.ticket_gst, seats = EXCLUDED.seats,
       is_3d = EXCLUDED.is_3d, mc = EXCLUDED.mc, ticket_nett = EXCLUDED.ticket_nett, online_total = EXCLUDED.online_total,
       canteen_total = EXCLUDED.canteen_total, parking_total = EXCLUDED.parking_total, other_total = EXCLUDED.other_total,
       reason = EXCLUDED.reason, note = NULL, manager_id = EXCLUDED.manager_id, entered_by = EXCLUDED.entered_by,
       decided_by = NULL, submitted_at = now()
       WHERE exhibitor_shows.movie_id = EXCLUDED.movie_id AND exhibitor_shows.status <> 'APPROVED'
     RETURNING id`,
    [
      "show-" + crypto.randomBytes(8).toString("hex"),
      theatreId,
      screen.id,
      screen.name,
      date,
      slotKey,
      movie.id,
      label,
      time,
      timeReason,
      isExtra,
      didNotRun === null ? "SUBMITTED" : "DID_NOT_RUN",
      totals.canteenTotal,
      totals.parkingTotal,
      totals.otherTotal,
      didNotRun,
      who.managerId,
      who.name,
      JSON.stringify(sales.tickets),
      totals.ticketTotal,
      totals.ticketGst,
      screen.seats,
      sales.is3d,
      sales.mc,
      totals.ticketNett,
      sales.online,
    ]
  );
  if (!done.length) {
    const [now] = await query<{ movie_id: string; name: string | null }>(
      `SELECT s.movie_id, m.name FROM exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id WHERE ${ONE_SHOW}`,
      slot
    );
    if (now?.movie_id === movie.id) throw new Problem(approved(who, "changed"), 409);
    throw new Problem(`This show time is already entered for ${now?.name ?? "another movie"}.`, 409);
  }
  if (who.managerId) await reopenDay(theatreId, date);
  return { ok: true, ...totals };
}

const approved = (who: Enterer, what: "changed" | "cleared") =>
  who.managerId ? `The admin has approved this show, so it can't be ${what}.` : `This show is approved. Reopen it before it can be ${what}.`;

// A manager changing a show reopens their day; they close it again when they're done. An admin's change doesn't.
const reopenDay = (theatreId: string, date: string) => query("DELETE FROM exhibitor_days WHERE theatre_id = $1 AND date = $2", [theatreId, date]);

/** Clears a show, such as one entered under the wrong movie, so the show time is free again. */
export async function removeShow(theatreId: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const date = isoDate(body.date);
  const args = [theatreId, String(body.screenId ?? ""), date, String(body.slotKey ?? ""), String(body.movieId ?? "")];
  const where = `${ONE_SHOW} AND s.movie_id = $5`;
  const gone = await query(`DELETE FROM exhibitor_shows s WHERE ${where} AND s.status <> 'APPROVED' RETURNING s.id`, args);
  if (!gone.length && (await query(`SELECT 1 FROM exhibitor_shows s WHERE ${where}`, args)).length) throw new Problem(approved(who, "cleared"), 409);
  if (who.managerId) await reopenDay(theatreId, date);
  return { ok: true };
}
