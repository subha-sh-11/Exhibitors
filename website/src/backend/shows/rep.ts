import crypto from "crypto";
import { bookedHere, movieRuns } from "@/backend/bookings";
import { addDays, clockInIndia, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isClock, isoDate, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { dayName, getMovie, listMovies, type MovieInfo } from "@/backend/movies";
import { officeContact } from "@/backend/people";
import type { RepInfo } from "@/backend/reps";
import { getMoviePrices, getSetup, getTheatre, listTheatres, type TheatreInfo } from "@/backend/theatres";
import { readItems, readParking, showTotals, startingLines, ticketsSold, type Charged, type ChargedPrices, type ShowLines } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { linesOf, ONE_SHOW, SHOW, SHOW_FROM, slotId, SUMS, totalsFrom, totalsOf, type ShowRow, type ShowStatus, type Sums } from "./common";

// Shows as a theatre's manager or representative sees them on the phone app: their day, sending a show, and closing the day.

const theatreRef = (t: TheatreInfo) => ({ id: t.id, name: t.name, station: t.centre, area: t.district });
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

async function repTheatreIds(rep: RepInfo): Promise<string[]> {
  const rows = await query<{ id: string }>(
    rep.kind === "manager"
      ? "SELECT theatre_id AS id FROM manager_theatres WHERE rep_id = $1"
      : "SELECT theatre_id::text AS id FROM assignments WHERE rep_id = $1",
    [rep.id]
  );
  return rows.map((r) => r.id);
}

/** A rep or manager only ever reaches the theatres assigned to them. */
async function repTheatre(rep: RepInfo, theatreId: string): Promise<TheatreInfo> {
  if (!(await repTheatreIds(rep)).includes(theatreId)) throw new Problem("This theatre isn't assigned to you.", 404);
  return getTheatre(theatreId);
}

export async function repMe(rep: RepInfo) {
  const mine = new Set(await repTheatreIds(rep));
  const [all, office] = await Promise.all([listTheatres(), officeContact()]);
  const theatres = all.filter((t) => mine.has(t.id));
  return {
    rep,
    company: "Cine Exhibitors",
    /** Who to call at the office, if the office has set it. */
    office,
    today: todayInIndia(),
    theatres: theatres.map(theatreRef).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** A movie the office is still setting up, or whose release is after this day. */
const opensLater = (m: MovieInfo, date: string) => m.status === "setting_up" || (!!m.releaseOn && m.releaseOn > date);

const NOTHING: ShowLines = { tickets: [], canteen: [], parking: [], other: [] };

/** One theatre on one day: every show time with what was entered for it, and the movies to choose from. */
export async function repDay(rep: RepInfo, theatreId: string, day: string) {
  const date = isoDate(day);
  const today = todayInIndia();
  if (date > today) throw new Problem("You can't open a day that hasn't come yet.");
  const theatre = await repTheatre(rep, theatreId);
  const [setup, movies, runs, entered, closed, recent] = await Promise.all([
    getSetup(theatreId),
    listMovies(),
    movieRuns(),
    query<ShowRow>(
      `SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.theatre_id = $1 AND s.date = $2`,
      [theatreId, date]
    ),
    query<{ closed_at: Date }>("SELECT closed_at FROM exhibitor_days WHERE theatre_id = $1 AND date = $2", [theatreId, date]),
    // Each usual show's latest day in the past week, for start times moved for a long movie.
    query<{ movie_id: string; screen_id: string; slot_key: string; time: string | null; time_reason: string | null; day: string }>(
      `SELECT DISTINCT ON (movie_id, screen_id, slot_key) movie_id, screen_id, slot_key, time, time_reason, date::text AS day
         FROM exhibitor_shows WHERE theatre_id = $1 AND NOT is_extra AND date < $2 AND date >= $3
        ORDER BY movie_id, screen_id, slot_key, date DESC`,
      [theatreId, date, addDays(date, -7)]
    ),
  ]);

  const usual = new Map(setup.timings.map((t) => [t.key, t.time]));
  const shows = entered.map((r) => ({
    screenId: r.screen_id,
    screenName: r.screen_name,
    slotKey: r.slot_key,
    label: r.label,
    time: r.time,
    usualTime: r.is_extra ? null : (usual.get(r.slot_key) ?? null),
    timeReason: r.time_reason,
    isExtra: r.is_extra,
    status: r.status as ShowStatus,
    reason: r.reason,
    note: r.note,
    /** Who wrote the note, when the office has their name. */
    noteBy: r.note ? r.decider || null : null,
    ...linesOf(r),
    ...showTotals(linesOf(r)),
    movieId: r.movie_id as string | null,
    movieName: r.movie_name,
  }));
  type Slot = (typeof shows)[number];
  const taken = new Set(shows.map((s) => slotId(s.screenId, s.slotKey)));

  const screens = theatre.screens.map((screen) => {
    const empty: Slot[] = setup.timings
      .filter((t) => !taken.has(slotId(screen.id, t.key)))
      .map((t) => ({
        screenId: screen.id,
        screenName: screen.name,
        slotKey: t.key,
        label: t.label,
        time: t.time,
        usualTime: t.time,
        timeReason: null,
        isExtra: false,
        status: "OPEN",
        reason: null,
        note: null,
        noteBy: null,
        ...NOTHING,
        ...showTotals(NOTHING),
        movieId: null,
        movieName: null,
      }));
    return {
      id: screen.id,
      name: screen.name,
      seats: screen.seats,
      shows: [...shows.filter((s) => s.screenId === screen.id), ...empty].sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "")),
    };
  });

  // A show already entered stays open to corrections, even if its booking has changed since.
  const canEnter = (m: MovieInfo) =>
    m.status === "running" &&
    !opensLater(m, date) &&
    (bookedHere(runs, m.id, theatreId, date) || shows.some((s) => s.movieId === m.id));
  // The week each movie playing here is in on this day: from its release, or from its first booked day
  // here when it has no release date. Then what the tickets sold here in those weeks, up to this day.
  const weeks = movies
    .filter((m) => canEnter(m) || shows.some((s) => s.movieId === m.id))
    .flatMap((m) => {
      const booked = runs.filter((r) => r.movieId === m.id && r.theatreId === theatreId && r.startsOn <= date).map((r) => r.startsOn);
      const start = m.releaseOn ?? booked.sort()[0];
      if (!start || start > date) return [];
      const n = Math.floor(daysBetween(start, date) / 7) + 1;
      return [{ movieId: m.id, n, from: addDays(start, 7 * (n - 1)) }];
    });
  const [sold] = weeks.length
    ? await query<{ gross: string; gst: string }>(
        `SELECT COALESCE(SUM(s.ticket_total), 0) AS gross, COALESCE(SUM(s.ticket_gst), 0) AS gst
           FROM exhibitor_shows s JOIN unnest($2::text[], $3::date[]) AS w (movie_id, from_on) ON w.movie_id = s.movie_id
          WHERE s.theatre_id = $1 AND s.date >= w.from_on AND s.date <= $4::date`,
        [theatreId, weeks.map((w) => w.movieId), weeks.map((w) => w.from), date]
      )
    : [];
  /** Gross is what the tickets sold for, nett is that less the GST in it. Null with no movie playing. */
  const week = sold
    ? {
        gross: round2(Number(sold.gross)),
        nett: round2(Number(sold.gross) - Number(sold.gst)),
        from: weeks.map((w) => w.from).sort()[0],
        numbers: [...new Set(weeks.map((w) => w.n))].sort((a, b) => a - b),
      }
    : null;

  /** When a movie still to come opens here: its release, or its booking's first day if that's later. */
  const opensHere = (m: MovieInfo) => {
    const booked = runs.filter((r) => r.movieId === m.id);
    if (!booked.length) return opensLater(m, date) ? { on: m.releaseOn } : null;
    const next = booked
      .filter((r) => r.theatreId === theatreId && (!r.endsOn || r.endsOn >= date))
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
    if (!next || (next.startsOn <= date && !opensLater(m, date))) return null;
    return { on: m.releaseOn && m.releaseOn > next.startsOn ? m.releaseOn : next.startsOn };
  };
  return {
    date,
    today,
    /** At a multiplex the rep can move a usual show's start time, such as for a long movie. */
    multiplex: theatre.type === "multiplex",
    theatre: theatreRef(theatre),
    closedAt: closed[0]?.closed_at.toISOString() ?? null,
    week,
    screens,
    // A finished movie stays here only for shows already entered for it.
    movies: movies
      .filter((m) => canEnter(m) || shows.some((s) => s.movieId === m.id))
      .map((m) => ({
        id: m.id,
        name: m.name,
        language: m.language,
        dayName: dayName(date, m.releaseOn),
        canEnter: canEnter(m),
        shows: shows.filter((s) => s.movieId === m.id),
        movedTimes: recent
          .filter((r) => r.movie_id === m.id && r.time && r.time_reason)
          .map((r) => ({ screenId: r.screen_id, slotKey: r.slot_key, time: r.time, reason: r.time_reason, date: r.day })),
      })),
    upcoming: movies
      .filter((m) => m.status !== "finished" && !canEnter(m))
      .flatMap((m) => {
        const opens = opensHere(m);
        return opens ? [{ id: m.id, name: m.name, language: m.language, opensOn: opens.on, settingUp: m.status === "setting_up" }] : [];
      }),
  };
}



/** Shows the office has sent back at these theatres, from any day, oldest first. */
async function sentBackAt(theatres: { id: string; name: string }[]) {
  const names = new Map(theatres.map((t) => [t.id, t.name]));
  const rows = await query<ShowRow>(
    `SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.status = 'SENT_BACK' AND s.theatre_id = ANY($1) ORDER BY s.date, s.time NULLS LAST LIMIT 30`,
    [[...names.keys()]]
  );
  return rows.map((r) => ({
    theatreId: r.theatre_id,
    theatreName: names.get(r.theatre_id) ?? "",
    date: r.day,
    screenId: r.screen_id,
    screenName: r.screen_name,
    slotKey: r.slot_key,
    label: r.label,
    movieId: r.movie_id,
    movieName: r.movie_name ?? "",
    note: r.note ?? "",
    noteBy: r.decider || null,
  }));
}

/** A day at each of the rep's theatres, today unless another is asked for: what's waiting for them, and the movies entered so far. */
export async function repToday(rep: RepInfo, day?: string | null) {
  const { theatres, today } = await repMe(rep);
  const date = day ? isoDate(day) : today;
  const [sentBack, ...days] = await Promise.all([sentBackAt(theatres), ...theatres.map((t) => repDay(rep, t.id, date))]);
  const now = clockInIndia();
  return {
    today,
    /** The day shown. */
    date,
    /** Sent back by the office, from any day. */
    sentBack,
    /** Shows that have started on the day and aren't entered yet. A closed day has none. */
    toEnter: days
      .filter((d) => !d.closedAt && d.movies.some((m) => m.canEnter))
      .flatMap((d) =>
        d.screens.flatMap((screen) =>
          screen.shows
            .filter((x) => x.status === "OPEN" && x.time && (date < today || x.time <= now))
            .map((x) => ({
              theatreId: d.theatre.id,
              theatreName: d.theatre.name,
              date,
              screenId: screen.id,
              screenName: screen.name,
              slotKey: x.slotKey,
              label: x.label,
              time: x.time,
            }))
        )
      )
      .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "")),
    theatres: days.map((d) => {
      const slots = d.screens.flatMap((s) => s.shows);
      return {
        theatre: d.theatre,
        date: d.date,
        running: d.movies.filter((m) => m.canEnter).length,
        slots: slots.length,
        done: slots.filter((s) => s.status !== "OPEN" && s.status !== "SENT_BACK").length,
        sentBack: slots.filter((s) => s.status === "SENT_BACK").length,
        ...totalsOf(slots),
        /** Tickets sold: the audience. */
        tickets: slots.reduce((n, s) => n + ticketsSold(s.tickets), 0),
        week: d.week,
        closedAt: d.closedAt,
        movies: d.movies
          .filter((m) => m.shows.length)
          .map((m) => ({
            id: m.id,
            name: m.name,
            language: m.language,
            dayName: m.dayName,
            shows: m.shows.filter((s) => !s.reason).length,
            sentBack: m.shows.filter((s) => s.status === "SENT_BACK").length,
            ...totalsOf(m.shows),
          })),
        upcoming: d.upcoming,
      };
    }),
  };
}

/** The latest price charged for each item at a theatre, over its last 40 shows. */
async function chargedPrices(theatreId: string, movieId?: string): Promise<ChargedPrices> {
  const rows = await query<ShowLines & { at: string }>(
    `SELECT tickets, canteen, parking, other, EXTRACT(EPOCH FROM submitted_at) * 1000 AS at FROM exhibitor_shows
      WHERE theatre_id = $1 AND reason IS NULL ${movieId ? "AND movie_id = $2" : ""}
      ORDER BY date DESC, time DESC NULLS LAST, submitted_at DESC LIMIT 40`,
    movieId ? [theatreId, movieId] : [theatreId]
  );
  const out: ChargedPrices = { tickets: {}, canteen: {}, parking: {}, other: {} };
  // Only a price something sold at. One left on an unsold line may be out of date.
  const keep = (into: Record<string, Charged>, name: string, price: number | null, sold: number | null, at: number) => {
    if (price !== null && sold) into[name.toLowerCase()] ??= { name, price, at };
  };
  for (const r of rows) {
    const at = Number(r.at);
    r.tickets.forEach((l) => keep(out.tickets, l.item, l.price, l.qty, at));
    r.canteen.forEach((l) => keep(out.canteen, l.item, l.price, l.qty, at));
    r.other.forEach((l) => keep(out.other, l.item, l.price, l.qty, at));
    r.parking.forEach((l) => keep(out.parking, l.type, l.rate, l.vehicles, at));
  }
  return out;
}

/** What a new show of this movie starts with at this theatre. */
export async function repLines(rep: RepInfo, theatreId: string, movieId: string): Promise<ShowLines> {
  await repTheatre(rep, theatreId);
  return startingLinesAt(theatreId, movieId);
}

/** What a new show of this movie starts with at a theatre: its prices, and what was charged lately. */
export async function startingLinesAt(theatreId: string, movieId: string): Promise<ShowLines> {
  await getMovie(movieId);
  const [setup, here, everywhere, chargedForMovie, chargedAtTheatre] = await Promise.all([
    getSetup(theatreId),
    getMoviePrices(movieId, theatreId),
    getMoviePrices(movieId, ""),
    chargedPrices(theatreId, movieId),
    chargedPrices(theatreId),
  ]);
  return startingLines({
    theatre: setup.prices,
    theatreSavedAt: setup.savedAt,
    movieHere: here.prices,
    movieEverywhere: everywhere.prices,
    chargedForMovie,
    chargedAtTheatre,
  });
}

/** Saves a show: what it earned, or why it didn't run. The server works out every total. */
export async function repSaveShow(rep: RepInfo, theatreId: string, body: Record<string, unknown>) {
  return saveShowAt(await repTheatre(rep, theatreId), { repId: rep.id, name: rep.name }, body);
}

/** The office entering a show for a theatre, as its manager would on the phone. by is who at the office. */
export async function officeSaveShow(by: string, theatreId: string, body: Record<string, unknown>) {
  return saveShowAt(await getTheatre(theatreId), { repId: null, name: by }, body);
}

async function saveShowAt(theatre: TheatreInfo, who: { repId: string | null; name: string }, body: Record<string, unknown>) {
  const theatreId = theatre.id;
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
    if (!entered.length) throw new Problem("This movie isn't booked at this theatre on that day. Ask the office to check the booking.");
  }

  const setup = await getSetup(theatreId);
  const slotKey = words(body.slotKey, 60);
  const usual = setup.timings.find((t) => t.key === slotKey);
  const slot = [theatreId, screen.id, date, slotKey];
  const [saved] = await query<ShowRow>(
    `SELECT ${SHOW} FROM ${SHOW_FROM} WHERE ${ONE_SHOW}`,
    slot
  );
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
    // A show already sent keeps its time, even if the office has changed the usual one since.
    if (time !== usual.time && !timeReason && time !== saved?.time) throw new Problem("Say why the start time changed.");
  }

  const didNotRun = body.didNotRun === undefined ? null : words(body.didNotRun, 200);
  if (didNotRun === "") throw new Problem("Say why the show didn't run.");
  let lines = NOTHING;
  if (didNotRun === null) {
    const tickets = readItems(body.tickets, "ticket");
    if (!tickets.ok) throw new Problem(tickets.error);
    const canteen = readItems(body.canteen, "canteen");
    if (!canteen.ok) throw new Problem(canteen.error);
    const parking = readParking(body.parking, setup.prices.parking);
    if (!parking.ok) throw new Problem(parking.error);
    const other = readItems(body.other, "other income");
    if (!other.ok) throw new Problem(other.error);
    lines = { tickets: tickets.value, canteen: canteen.value, parking: parking.value, other: other.value };
  }
  const totals = showTotals(lines);

  // The table holds one movie per show time, so two phones can't both take it.
  const done = await query(
    `INSERT INTO exhibitor_shows (id, theatre_id, screen_id, screen_name, date, slot_key, movie_id, label, time, time_reason,
       is_extra, status, canteen, parking, other, canteen_total, parking_total, other_total, reason, rep_id, entered_by,
       tickets, ticket_total, ticket_gst, seats)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
     ON CONFLICT (theatre_id, screen_id, date, slot_key) DO UPDATE SET
       screen_name = EXCLUDED.screen_name, time = EXCLUDED.time, time_reason = EXCLUDED.time_reason, status = EXCLUDED.status,
       canteen = EXCLUDED.canteen, parking = EXCLUDED.parking, other = EXCLUDED.other,
       tickets = EXCLUDED.tickets, ticket_total = EXCLUDED.ticket_total, ticket_gst = EXCLUDED.ticket_gst, seats = EXCLUDED.seats,
       canteen_total = EXCLUDED.canteen_total, parking_total = EXCLUDED.parking_total, other_total = EXCLUDED.other_total,
       reason = EXCLUDED.reason, note = NULL, rep_id = EXCLUDED.rep_id, entered_by = EXCLUDED.entered_by,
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
      JSON.stringify(lines.canteen),
      JSON.stringify(lines.parking),
      JSON.stringify(lines.other),
      totals.canteenTotal,
      totals.parkingTotal,
      totals.otherTotal,
      didNotRun,
      who.repId,
      who.name,
      JSON.stringify(lines.tickets),
      totals.ticketTotal,
      totals.ticketGst,
      screen.seats,
    ]
  );
  if (!done.length) {
    const [now] = await query<{ movie_id: string; name: string | null }>(
      `SELECT s.movie_id, m.name FROM exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id WHERE ${ONE_SHOW}`,
      slot
    );
    if (now?.movie_id === movie.id) {
      throw new Problem(who.repId ? "The office has approved this show, so it can't be changed." : "This show is approved. Reopen the day to change it.", 409);
    }
    throw new Problem(`This show time is already entered for ${now?.name ?? "another movie"}.`, 409);
  }
  // The office adding a show doesn't undo the rep closing their day.
  if (who.repId) await reopenDay(theatreId, date);
  return { ok: true, ...totals };
}

// Changing a show reopens the rep's day; they close it again when they're done.
const reopenDay = (theatreId: string, date: string) =>
  query("DELETE FROM exhibitor_days WHERE theatre_id = $1 AND date = $2", [theatreId, date]);

/** Clears a show, such as one entered under the wrong movie, so the show time is free again. */
export async function repRemoveShow(rep: RepInfo, theatreId: string, body: Record<string, unknown>) {
  await repTheatre(rep, theatreId);
  const date = await removeShowAt(theatreId, body, "The office has approved this show, so it can't be cleared.");
  await reopenDay(theatreId, date);
  return { ok: true };
}

/** The office clearing a show it, or the theatre, entered. */
export async function officeRemoveShow(theatreId: string, body: Record<string, unknown>) {
  await getTheatre(theatreId);
  await removeShowAt(theatreId, body, "This show is approved. Reopen the day to clear it.");
  return { ok: true };
}

async function removeShowAt(theatreId: string, body: Record<string, unknown>, approved: string) {
  const date = isoDate(body.date);
  const args = [theatreId, String(body.screenId ?? ""), date, String(body.slotKey ?? ""), String(body.movieId ?? "")];
  const where = `${ONE_SHOW} AND s.movie_id = $5`;
  const gone = await query(`DELETE FROM exhibitor_shows s WHERE ${where} AND s.status <> 'APPROVED' RETURNING s.id`, args);
  if (!gone.length && (await query(`SELECT 1 FROM exhibitor_shows s WHERE ${where}`, args)).length) throw new Problem(approved, 409);
  return date;
}

/** The rep says every show of the day is in. A show time left empty had no show. */
export async function repCloseDay(rep: RepInfo, theatreId: string, body: Record<string, unknown>) {
  const view = await repDay(rep, theatreId, String(body.date ?? ""));
  const back = view.screens.flatMap((s) => s.shows).filter((s) => s.status === "SENT_BACK").length;
  if (back) {
    throw new Problem(
      `${back} ${back === 1 ? "show was" : "shows were"} sent back by the office. Correct ${back === 1 ? "it" : "them"} first.`
    );
  }
  await query(
    `INSERT INTO exhibitor_days (theatre_id, date, closed_at, closed_by) VALUES ($1,$2,now(),$3)
     ON CONFLICT (theatre_id, date) DO UPDATE SET closed_at = now(), closed_by = EXCLUDED.closed_by`,
    [theatreId, view.date, rep.name]
  );
  return { ok: true };
}

/** The rep's days at a theatre, newest first. */
export async function repHistory(rep: RepInfo, theatreId: string) {
  await repTheatre(rep, theatreId);
  const [rows, closed] = await Promise.all([
    query<
      Sums & { day: string; shows: string; back: boolean; approved: boolean; movies: { name: string; releaseOn: string | null }[] }
    >(
      `SELECT s.date::text AS day, ${SUMS},
              COUNT(*) FILTER (WHERE s.reason IS NULL) AS shows, BOOL_OR(s.status = 'SENT_BACK') AS back, BOOL_AND(s.status = 'APPROVED') AS approved,
              JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('id', m.id, 'name', m.name, 'releaseOn', m.release_on)) AS movies
         FROM exhibitor_shows s JOIN movies m ON m.id = s.movie_id
        WHERE s.theatre_id = $1 GROUP BY s.date ORDER BY s.date DESC LIMIT 60`,
      [theatreId]
    ),
    query<{ day: string }>("SELECT date::text AS day FROM exhibitor_days WHERE theatre_id = $1", [theatreId]),
  ]);
  const closedDays = new Set(closed.map((c) => c.day));
  return {
    today: todayInIndia(),
    days: rows.map((r) => {
      return {
        date: r.day,
        ...totalsFrom(r),
        shows: Number(r.shows),
        closed: closedDays.has(r.day),
        status: r.back ? "SENT_BACK" : r.approved ? "APPROVED" : "PENDING",
        movies: r.movies.map((m) => ({ name: m.name, dayName: dayName(r.day, m.releaseOn) })),
      };
    }),
  };
}
