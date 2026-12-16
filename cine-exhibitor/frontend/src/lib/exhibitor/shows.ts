import crypto from "crypto";
import { isoDate, Problem, query, todayInIndia } from "./db";
import {
  readItems,
  readParking,
  showTotals,
  startingLines,
  type Charged,
  type ChargedPrices,
  type ItemLine,
  type ParkingLine,
  type ShowLines,
} from "./lines";
import { dayName, getMovie, listMovies, type MovieInfo } from "./movies";
import { getMoviePrices, getSetup, getTheatre, isClock, listTheatres, type TheatreInfo } from "./theatres";

// Shows: what the rep enters, and what the office does with them.

/** OPEN: to enter. SUBMITTED: waiting for the office. SENT_BACK: the office wants a fix. */
export type ShowStatus = "OPEN" | "SUBMITTED" | "APPROVED" | "SENT_BACK" | "DID_NOT_RUN";
export type RepInfo = { id: string; name: string; phone: string };

type ShowRow = {
  id: string;
  theatre_id: string;
  screen_id: string;
  screen_name: string;
  day: string;
  slot_key: string;
  movie_id: string;
  movie_name: string | null;
  label: string;
  time: string | null;
  time_reason: string | null;
  is_extra: boolean;
  status: Exclude<ShowStatus, "OPEN">;
  canteen: ItemLine[];
  parking: ParkingLine[];
  other: ItemLine[];
  reason: string | null;
  note: string | null;
  entered_by: string | null;
  decided_by: string | null;
};
const SHOW = `s.id, s.theatre_id, s.screen_id, s.screen_name, s.date::text AS day, s.slot_key, s.movie_id, m.name AS movie_name,
  s.label, s.time, s.time_reason, s.is_extra, s.status, s.canteen, s.parking, s.other, s.reason, s.note,
  s.entered_by, s.decided_by`;
const ONE_SHOW = "s.theatre_id = $1 AND s.screen_id = $2 AND s.date = $3 AND s.slot_key = $4";

const linesOf = (r: ShowRow): ShowLines => ({ canteen: r.canteen, parking: r.parking, other: r.other });
const slotId = (screenId: string, slotKey: string) => `${screenId}|${slotKey}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

const words = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---- The rep's side ----

const theatreRef = (t: TheatreInfo) => ({ id: t.id, name: t.name, station: t.centre, area: t.district });

async function repTheatreIds(repId: string): Promise<string[]> {
  const rows = await query<{ id: string }>("SELECT theatre_id::text AS id FROM assignments WHERE rep_id = $1", [repId]);
  return rows.map((r) => r.id);
}

/** A rep only ever reaches the theatres assigned to them. */
async function repTheatre(rep: RepInfo, theatreId: string): Promise<TheatreInfo> {
  if (!(await repTheatreIds(rep.id)).includes(theatreId)) throw new Problem("This theatre isn't assigned to you.", 404);
  return getTheatre(theatreId);
}

export async function repMe(rep: RepInfo) {
  const mine = new Set(await repTheatreIds(rep.id));
  const theatres = (await listTheatres()).filter((t) => mine.has(t.id));
  return {
    rep,
    company: "Cine Exhibitors",
    today: todayInIndia(),
    theatres: theatres.map(theatreRef).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** A movie the office is still setting up, or whose release is after this day. */
const opensLater = (m: MovieInfo, date: string) => m.status === "setting_up" || (!!m.releaseOn && m.releaseOn > date);

const NOTHING: ShowLines = { canteen: [], parking: [], other: [] };

/** One theatre on one day: every show time with what was entered for it, and the movies to choose from. */
export async function repDay(rep: RepInfo, theatreId: string, day: string) {
  const date = isoDate(day);
  const today = todayInIndia();
  if (date > today) throw new Problem("You can't open a day that hasn't come yet.");
  const theatre = await repTheatre(rep, theatreId);
  const [setup, movies, entered, closed, recent] = await Promise.all([
    getSetup(theatreId),
    listMovies(),
    query<ShowRow>(
      `SELECT ${SHOW} FROM exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id WHERE s.theatre_id = $1 AND s.date = $2`,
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

  const canEnter = (m: MovieInfo) => m.status === "running" && !opensLater(m, date);
  return {
    date,
    today,
    /** At a multiplex the rep can move a usual show's start time, such as for a long movie. */
    multiplex: theatre.type === "multiplex",
    theatre: theatreRef(theatre),
    closedAt: closed[0]?.closed_at.toISOString() ?? null,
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
      .filter((m) => m.status !== "finished" && opensLater(m, date))
      .map((m) => ({ id: m.id, name: m.name, language: m.language, opensOn: m.releaseOn, settingUp: m.status === "setting_up" })),
  };
}

type Totals = { canteenTotal: number; parkingTotal: number; otherTotal: number; income: number };
const totalsOf = (list: Totals[]): Totals => ({
  canteenTotal: round2(list.reduce((n, s) => n + s.canteenTotal, 0)),
  parkingTotal: round2(list.reduce((n, s) => n + s.parkingTotal, 0)),
  otherTotal: round2(list.reduce((n, s) => n + s.otherTotal, 0)),
  income: round2(list.reduce((n, s) => n + s.income, 0)),
});

/** Today at each of the rep's theatres, and the movies entered so far. */
export async function repToday(rep: RepInfo) {
  const { theatres, today } = await repMe(rep);
  const days = await Promise.all(theatres.map((t) => repDay(rep, t.id, today)));
  return {
    today,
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
    `SELECT canteen, parking, other, EXTRACT(EPOCH FROM submitted_at) * 1000 AS at FROM exhibitor_shows
      WHERE theatre_id = $1 AND reason IS NULL ${movieId ? "AND movie_id = $2" : ""}
      ORDER BY date DESC, time DESC NULLS LAST, submitted_at DESC LIMIT 40`,
    movieId ? [theatreId, movieId] : [theatreId]
  );
  const out: ChargedPrices = { canteen: {}, parking: {}, other: {} };
  // Only a price something sold at. One left on an unsold line may be out of date.
  const keep = (into: Record<string, Charged>, name: string, price: number | null, sold: number | null, at: number) => {
    if (price !== null && sold) into[name.toLowerCase()] ??= { name, price, at };
  };
  for (const r of rows) {
    const at = Number(r.at);
    r.canteen.forEach((l) => keep(out.canteen, l.item, l.price, l.qty, at));
    r.other.forEach((l) => keep(out.other, l.item, l.price, l.qty, at));
    r.parking.forEach((l) => keep(out.parking, l.type, l.rate, l.vehicles, at));
  }
  return out;
}

/** What a new show of this movie starts with at this theatre. */
export async function repLines(rep: RepInfo, theatreId: string, movieId: string): Promise<ShowLines> {
  await repTheatre(rep, theatreId);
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
  const date = isoDate(body.date);
  if (date > todayInIndia()) throw new Problem("You can't enter a show for a day that hasn't come yet.");
  const theatre = await repTheatre(rep, theatreId);
  const screen = theatre.screens.find((s) => s.id === body.screenId);
  if (!screen) throw new Problem("Choose a screen at this theatre.");
  const movie = await getMovie(String(body.movieId ?? ""));
  if (movie.status === "finished") throw new Problem("This movie has finished, so its shows can't be entered.");
  if (opensLater(movie, date)) throw new Problem("This movie hadn't opened on that day.");

  const setup = await getSetup(theatreId);
  const slotKey = words(body.slotKey, 60);
  const usual = setup.timings.find((t) => t.key === slotKey);
  const slot = [theatreId, screen.id, date, slotKey];
  const [saved] = await query<ShowRow>(
    `SELECT ${SHOW} FROM exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id WHERE ${ONE_SHOW}`,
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
    const canteen = readItems(body.canteen, "canteen");
    if (!canteen.ok) throw new Problem(canteen.error);
    const parking = readParking(body.parking, setup.prices.parking);
    if (!parking.ok) throw new Problem(parking.error);
    const other = readItems(body.other, "other income");
    if (!other.ok) throw new Problem(other.error);
    lines = { canteen: canteen.value, parking: parking.value, other: other.value };
  }
  const totals = showTotals(lines);

  // The table holds one movie per show time, so two phones can't both take it.
  const done = await query(
    `INSERT INTO exhibitor_shows (id, theatre_id, screen_id, screen_name, date, slot_key, movie_id, label, time, time_reason,
       is_extra, status, canteen, parking, other, canteen_total, parking_total, other_total, reason, rep_id, entered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
     ON CONFLICT (theatre_id, screen_id, date, slot_key) DO UPDATE SET
       screen_name = EXCLUDED.screen_name, time = EXCLUDED.time, time_reason = EXCLUDED.time_reason, status = EXCLUDED.status,
       canteen = EXCLUDED.canteen, parking = EXCLUDED.parking, other = EXCLUDED.other,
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
      rep.id,
      rep.name,
    ]
  );
  if (!done.length) {
    const [now] = await query<{ movie_id: string; name: string | null }>(
      `SELECT s.movie_id, m.name FROM exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id WHERE ${ONE_SHOW}`,
      slot
    );
    if (now?.movie_id === movie.id) throw new Problem("The office has approved this show, so it can't be changed.", 409);
    throw new Problem(`This show time is already entered for ${now?.name ?? "another movie"}.`, 409);
  }
  await reopenDay(theatreId, date);
  return { ok: true, ...totals };
}

// Changing a show reopens the rep's day; they close it again when they're done.
const reopenDay = (theatreId: string, date: string) =>
  query("DELETE FROM exhibitor_days WHERE theatre_id = $1 AND date = $2", [theatreId, date]);

/** Clears a show, such as one entered under the wrong movie, so the show time is free again. */
export async function repRemoveShow(rep: RepInfo, theatreId: string, body: Record<string, unknown>) {
  const date = isoDate(body.date);
  await repTheatre(rep, theatreId);
  const args = [theatreId, String(body.screenId ?? ""), date, String(body.slotKey ?? ""), String(body.movieId ?? "")];
  const where = `${ONE_SHOW} AND s.movie_id = $5`;
  const gone = await query(`DELETE FROM exhibitor_shows s WHERE ${where} AND s.status <> 'APPROVED' RETURNING s.id`, args);
  if (!gone.length && (await query(`SELECT 1 FROM exhibitor_shows s WHERE ${where}`, args)).length) {
    throw new Problem("The office has approved this show, so it can't be cleared.", 409);
  }
  await reopenDay(theatreId, date);
  return { ok: true };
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
    query<{
      day: string;
      canteen: string;
      parking: string;
      other: string;
      shows: string;
      back: boolean;
      approved: boolean;
      movies: { name: string; releaseOn: string | null }[];
    }>(
      `SELECT s.date::text AS day, SUM(s.canteen_total) AS canteen, SUM(s.parking_total) AS parking, SUM(s.other_total) AS other,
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
      const [canteenTotal, parkingTotal, otherTotal] = [r.canteen, r.parking, r.other].map(Number);
      return {
        date: r.day,
        canteenTotal,
        parkingTotal,
        otherTotal,
        income: round2(canteenTotal + parkingTotal + otherTotal),
        shows: Number(r.shows),
        closed: closedDays.has(r.day),
        status: r.back ? "SENT_BACK" : r.approved ? "APPROVED" : "PENDING",
        movies: r.movies.map((m) => ({ name: m.name, dayName: dayName(r.day, m.releaseOn) })),
      };
    }),
  };
}

// ---- The office's side ----

const MAX_SHOWS = 5000;

export type ShowFilter = { from?: string; to?: string; theatreId?: string; movieId?: string };

function whereOf(filter: ShowFilter) {
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (column: string, op: string, value: unknown) => {
    args.push(value);
    where.push(`${column} ${op} $${args.length}`);
  };
  if (filter.from) add("s.date", ">=", isoDate(filter.from));
  if (filter.to) add("s.date", "<=", isoDate(filter.to));
  if (filter.theatreId) add("s.theatre_id", "=", filter.theatreId);
  if (filter.movieId) add("s.movie_id", "=", filter.movieId);
  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", args };
}

/** Income between two dates, added up by day, movie and theatre. */
export async function officeSummary(filter: ShowFilter) {
  const { where, args } = whereOf(filter);
  type Sum = { key: string; name: string | null; shows: string; waiting: string; canteen: string; parking: string; other: string };
  const by = async (key: string, name: string, order: string) =>
    (
      await query<Sum>(
        `SELECT ${key} AS key, ${name} AS name,
                COUNT(*) FILTER (WHERE s.reason IS NULL) AS shows,
                COUNT(*) FILTER (WHERE s.status IN ('SUBMITTED', 'DID_NOT_RUN')) AS waiting,
                SUM(s.canteen_total) AS canteen, SUM(s.parking_total) AS parking, SUM(s.other_total) AS other
           FROM exhibitor_shows s
           LEFT JOIN movies m ON m.id = s.movie_id
           LEFT JOIN theatres t ON t.id::text = s.theatre_id
          ${where} GROUP BY 1, 2 ORDER BY ${order}`,
        args
      )
    ).map((r) => {
      const [canteenTotal, parkingTotal, otherTotal] = [r.canteen, r.parking, r.other].map(Number);
      return {
        key: r.key,
        name: r.name ?? "",
        shows: Number(r.shows),
        waiting: Number(r.waiting),
        canteenTotal,
        parkingTotal,
        otherTotal,
        income: round2(canteenTotal + parkingTotal + otherTotal),
      };
    });
  const most = "SUM(s.canteen_total + s.parking_total + s.other_total) DESC, 2";
  const [days, movies, theatres] = await Promise.all([
    by("s.date::text", "NULL::text", "1"),
    by("s.movie_id", "m.name", most),
    by("s.theatre_id", "t.theatre", most),
  ]);
  return {
    total: {
      shows: days.reduce((n, d) => n + d.shows, 0),
      waiting: days.reduce((n, d) => n + d.waiting, 0),
      ...totalsOf(days),
    },
    days,
    movies,
    theatres,
  };
}
export type Summary = Awaited<ReturnType<typeof officeSummary>>;
export type SummaryRow = Summary["days"][number];

/** How today is going: which theatres have closed the day, and which have nobody to enter it. */
export async function officeToday() {
  const today = todayInIndia();
  const [theatres, covered, closed, entered] = await Promise.all([
    listTheatres(),
    query<{ id: string }>(
      "SELECT a.theatre_id::text AS id FROM assignments a JOIN reps r ON r.id = a.rep_id AND r.status = 'approved'"
    ),
    query<{ id: string }>("SELECT theatre_id AS id FROM exhibitor_days WHERE date = $1", [today]),
    query<{ id: string }>("SELECT DISTINCT theatre_id AS id FROM exhibitor_shows WHERE date = $1", [today]),
  ]);
  const has = (rows: { id: string }[]) => {
    const ids = new Set(rows.map((r) => r.id));
    return theatres.filter((t) => ids.has(t.id)).length;
  };
  return { date: today, theatres: theatres.length, covered: has(covered), closed: has(closed), entered: has(entered) };
}
export type Today = Awaited<ReturnType<typeof officeToday>>;

/** Shows between two dates, newest first, with every line. */
export async function officeShows(filter: ShowFilter) {
  const { where, args } = whereOf(filter);
  const rows = await query<ShowRow & { theatre_name: string | null }>(
    `SELECT ${SHOW}, t.theatre AS theatre_name FROM exhibitor_shows s
       LEFT JOIN movies m ON m.id = s.movie_id
       LEFT JOIN theatres t ON t.id::text = s.theatre_id
      ${where}
      ORDER BY s.date DESC, theatre_name, s.screen_name, s.time LIMIT ${MAX_SHOWS + 1}`,
    args
  );
  return {
    truncated: rows.length > MAX_SHOWS,
    shows: rows.slice(0, MAX_SHOWS).map((r) => ({
      id: r.id,
      date: r.day,
      label: r.label,
      time: r.time,
      timeReason: r.time_reason,
      theatreId: r.theatre_id,
      theatreName: r.theatre_name ?? "",
      screenName: r.screen_name,
      movieId: r.movie_id,
      movieName: r.movie_name ?? "",
      status: r.status,
      reason: r.reason,
      note: r.note,
      enteredBy: r.entered_by,
      decidedBy: r.decided_by,
      ...linesOf(r),
      ...showTotals(linesOf(r)),
    })),
  };
}
export type OfficeShow = Awaited<ReturnType<typeof officeShows>>["shows"][number];

/** Approves shows, or sends them back to the rep with a note. */
export async function decideShows(body: Record<string, unknown>, by: string): Promise<{ changed: number }> {
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, MAX_SHOWS) : [];
  if (!ids.length) throw new Problem("Choose at least one show.");
  if (body.action === "approve") {
    const rows = await query(
      `UPDATE exhibitor_shows SET status = 'APPROVED', decided_by = $2, note = NULL
        WHERE id = ANY($1) AND status IN ('SUBMITTED', 'DID_NOT_RUN') RETURNING id`,
      [ids, by]
    );
    return { changed: rows.length };
  }
  if (body.action === "send_back") {
    const note = words(body.note, 300);
    if (!note) throw new Problem("Write a note so the representative knows what to correct.");
    const rows = await query(
      `UPDATE exhibitor_shows SET status = 'SENT_BACK', decided_by = $2, note = $3
        WHERE id = ANY($1) AND status IN ('SUBMITTED', 'DID_NOT_RUN', 'APPROVED') RETURNING id`,
      [ids, by, note]
    );
    return { changed: rows.length };
  }
  throw new Problem("Choose approve or send back.");
}
