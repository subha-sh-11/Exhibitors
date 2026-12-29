import type { PhoneUser } from "@/backend/access/phone";
import { officeContact } from "@/backend/admins";
import { cashOn } from "@/backend/cash-book/book";
import { addDays, clockInIndia, startsLater, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { dayName, listMovies, type MovieInfo } from "@/backend/movies";
import { getSetup, getSetups, listTheatres, openTheatre, type TheatreInfo } from "@/backend/theatres";
import { NOTHING_SOLD, showTotals, ticketsSold } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { salesOf, SHOW, SHOW_FROM, slotId, SUMS, totalsFrom, totalsOf, type ShowRow, type ShowStatus, type Sums } from "./common";
import { decideShows } from "./office";
import { adminName, opensLater, removeShow, saveShow, startingTicketsAt, type Enterer } from "./save";

// Shows on the phone app. A manager reaches the theatres given to them; an admin reaches every
// theatre, and can also approve shows and send them back.

const theatreRef = (t: TheatreInfo) => ({ id: t.id, name: t.name, station: t.centre, area: t.district });
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
export const enterer = (user: PhoneUser): Enterer => ({ managerId: user.managerId, name: user.managerId ? user.name : adminName(user.name) });

async function theatresOf(user: PhoneUser): Promise<TheatreInfo[]> {
  const all = await listTheatres();
  if (!user.managerId) return all;
  const rows = await query<{ id: string }>("SELECT theatre_id AS id FROM manager_theatres WHERE manager_id = $1", [user.managerId]);
  const mine = new Set(rows.map((r) => r.id));
  return all.filter((t) => mine.has(t.id));
}

/** Refuses a theatre that isn't this manager's. */
export async function reach(user: PhoneUser, theatreId: string): Promise<TheatreInfo> {
  if (user.managerId) {
    const mine = await query("SELECT 1 FROM manager_theatres WHERE manager_id = $1 AND theatre_id = $2", [user.managerId, theatreId]);
    if (!mine.length) throw new Problem("This theatre isn't assigned to you.", 404);
  }
  return openTheatre(theatreId);
}

export async function phoneMe(user: PhoneUser) {
  const [theatres, help] = await Promise.all([theatresOf(user), officeContact()]);
  return {
    user: { id: user.id, name: user.name, phone: user.phone, role: user.role },
    company: "Cine Exhibitors",
    /** Who to call for help, if an admin has set it. */
    help,
    today: todayInIndia(),
    theatres: theatres.map(theatreRef).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

type Recent = { theatre_id: string; movie_id: string; screen_id: string; slot_key: string; time: string | null; time_reason: string | null; day: string };
type Closed = { theatre_id: string; closed_at: Date };

function byTheatre<T extends { theatre_id: string }>(rows: T[]): (id: string) => T[] {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(r.theatre_id);
    if (list) list.push(r);
    else map.set(r.theatre_id, [r]);
  }
  return (id) => map.get(id) ?? [];
}

/**
 * Some theatres on one day: every show time with what was entered for it, and the movies to choose
 * from. Everything is read once for all of them, as an admin may have hundreds.
 */
async function daysAt(theatres: TheatreInfo[], day: string) {
  const date = isoDate(day);
  const today = todayInIndia();
  if (date > today) throw new Problem("You can't open a day that hasn't come yet.");
  const ids = theatres.map((t) => t.id);
  const [setups, cash, movies, enteredRows, closedRows, recentRows] = await Promise.all([
    getSetups(ids),
    cashOn(ids, date),
    listMovies(),
    query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.theatre_id = ANY($1) AND s.date = $2`, [ids, date]),
    query<Closed>("SELECT theatre_id, closed_at FROM exhibitor_days WHERE theatre_id = ANY($1) AND date = $2", [ids, date]),
    // Each usual show's latest day in the past week, for start times moved for a long movie.
    query<Recent>(
      `SELECT DISTINCT ON (theatre_id, movie_id, screen_id, slot_key) theatre_id, movie_id, screen_id, slot_key, time, time_reason, date::text AS day
         FROM exhibitor_shows WHERE theatre_id = ANY($1) AND NOT is_extra AND date < $2 AND date >= $3
        ORDER BY theatre_id, movie_id, screen_id, slot_key, date DESC`,
      [ids, date, addDays(date, -7)]
    ),
  ]);
  const enteredAt = byTheatre(enteredRows);
  const closedAt = byTheatre(closedRows);
  const recentAt = byTheatre(recentRows);

  const views = theatres.map((theatre) => {
    const setup = setups.get(theatre.id)!;
    const usual = new Map(setup.timings.map((t) => [t.key, t.time]));
    const shows = enteredAt(theatre.id).map((r) => ({
      id: r.id as string | null,
      screenId: r.screen_id,
      screenName: r.screen_name,
      slotKey: r.slot_key,
      label: r.label,
      time: r.time,
      usualTime: r.is_extra ? null : (usual.get(r.slot_key) ?? null),
      timeReason: r.time_reason,
      isExtra: r.is_extra,
      startsLater: false,
      status: r.status as ShowStatus,
      reason: r.reason,
      note: r.note,
      /** Who wrote the note, when their name is known. */
      noteBy: r.note ? r.decider || null : null,
      enteredBy: r.entered_by,
      ...salesOf(r),
      ...showTotals(salesOf(r)),
      movieId: r.movie_id as string | null,
      movieName: r.movie_name,
    }));
    type Slot = (typeof shows)[number];
    const taken = new Set(shows.map((s) => slotId(s.screenId, s.slotKey)));

    const screens = theatre.screens.map((screen) => {
      const empty: Slot[] = setup.timings
        .filter((t) => !taken.has(slotId(screen.id, t.key)))
        .map((t) => ({
          id: null,
          screenId: screen.id,
          screenName: screen.name,
          slotKey: t.key,
          label: t.label,
          time: t.time,
          usualTime: t.time,
          timeReason: null,
          isExtra: false,
          startsLater: startsLater(date, t.time),
          status: "OPEN",
          reason: null,
          note: null,
          noteBy: null,
          enteredBy: null,
          ...NOTHING_SOLD,
          ...showTotals(NOTHING_SOLD),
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
    // A finished movie stays here only for shows already entered for it.
    const here = movies.filter((m) => canEnter(m) || shows.some((s) => s.movieId === m.id));
    // The week each movie playing here is in on this day, counted from its release.
    const weeks = here.flatMap((m) => {
      const start = m.releaseOn;
      if (!start || start > date) return [];
      const n = Math.floor(daysBetween(start, date) / 7) + 1;
      return [{ movieId: m.id, n, from: addDays(start, 7 * (n - 1)) }];
    });

    /** When a movie still to come opens: its release. */
    const opensHere = (m: MovieInfo) => (opensLater(m, date) ? { on: m.releaseOn } : null);
    return {
      weeks,
      view: {
        date,
        today,
        /** At a multiplex a usual show's start time can be moved, such as for a long movie. */
        multiplex: theatre.type === "multiplex",
        theatre: theatreRef(theatre),
        /** The theatre's cash book on this day. */
        cash: cash.get(theatre.id)!,
        closedAt: closedAt(theatre.id)[0]?.closed_at.toISOString() ?? null,
        screens,
        movies: here.map((m) => ({
          id: m.id,
          name: m.name,
          language: m.language,
          dayName: dayName(date, m.releaseOn),
          canEnter: canEnter(m),
          shows: shows.filter((s) => s.movieId === m.id),
          movedTimes: recentAt(theatre.id)
            .filter((r) => r.movie_id === m.id && r.time && r.time_reason)
            .map((r) => ({ screenId: r.screen_id, slotKey: r.slot_key, time: r.time, reason: r.time_reason, date: r.day })),
        })),
        upcoming: movies
          .filter((m) => m.status !== "finished" && !canEnter(m))
          .flatMap((m) => {
            const opens = opensHere(m);
            return opens ? [{ id: m.id, name: m.name, language: m.language, opensOn: opens.on, settingUp: m.status === "setting_up" }] : [];
          }),
      },
    };
  });

  // What the tickets sold at each theatre in those weeks, up to this day.
  const asked = views.flatMap((v) => v.weeks.map((w) => ({ ...w, theatreId: v.view.theatre.id })));
  const sold = asked.length
    ? await query<{ theatre_id: string; gross: string; nett: string }>(
        `SELECT s.theatre_id, SUM(s.ticket_total) AS gross, SUM(s.ticket_nett) AS nett
           FROM exhibitor_shows s JOIN unnest($1::text[], $2::text[], $3::date[]) AS w (theatre_id, movie_id, from_on)
             ON w.theatre_id = s.theatre_id AND w.movie_id = s.movie_id
          WHERE s.date >= w.from_on AND s.date <= $4::date GROUP BY s.theatre_id`,
        [asked.map((w) => w.theatreId), asked.map((w) => w.movieId), asked.map((w) => w.from), date]
      )
    : [];
  const soldAt = byTheatre(sold);
  return views.map(({ view, weeks }) => {
    const s = soldAt(view.theatre.id)[0];
    const [gross, nett] = [Number(s?.gross ?? 0), Number(s?.nett ?? 0)];
    return {
      ...view,
      /** Gross is what the tickets sold for, nett is that less GST and the maintenance charge. Null with no movie playing. */
      week: weeks.length
        ? {
            gross: round2(gross),
            nett: round2(nett),
            from: weeks.map((w) => w.from).sort()[0],
            numbers: [...new Set(weeks.map((w) => w.n))].sort((a, b) => a - b),
          }
        : null,
    };
  });
}

/** One theatre on one day. */
export const phoneDay = async (user: PhoneUser, theatreId: string, day: string) => (await daysAt([await reach(user, theatreId)], day))[0];

/** Shows with one of these statuses at these theatres, from any day, oldest first. */
async function showsToDo(theatres: { id: string; name: string }[], statuses: ShowStatus[]) {
  const names = new Map(theatres.map((t) => [t.id, t.name]));
  const rows = await query<ShowRow>(
    `SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.status = ANY($2) AND s.theatre_id = ANY($1) ORDER BY s.date, s.time NULLS LAST, s.id LIMIT 30`,
    [[...names.keys()], statuses]
  );
  return rows.map((r) => ({
    id: r.id,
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
    /** Why it didn't run, or null when it did. */
    reason: r.reason,
    enteredBy: r.entered_by ?? "",
    tickets: ticketsSold(r.tickets),
    income: showTotals(salesOf(r)).income,
  }));
}

/** How many days back a manager is asked about a show nobody entered. The app's day arrows go as far. */
const LOOK_BACK = 7;
/** The most shows to fill sent at once. The rest follow as these are entered. */
const MOST_TO_FILL = 40;

/**
 * For a manager: every show time that has started with nothing entered for it, from today back LOOK_BACK days, oldest
 * first, so one tap opens it. Only on days a movie was running and the day isn't closed, and a past day only from the
 * theatre's first entered show, so a new theatre isn't asked about days before it used the app. Each comes with the
 * movie the screen played last before it, if that's still open, so the manager needn't choose; they can change it.
 */
async function showsToFill(theatres: TheatreInfo[], today: string) {
  if (!theatres.length) return { shows: [], count: 0 };
  const ids = theatres.map((t) => t.id);
  const from = addDays(today, -LOOK_BACK);
  type Slot = { theatre_id: string; day: string; screen_id: string; slot_key: string; movie_id: string; time: string | null; ran: boolean };
  const [setups, movies, entered, closed, firsts] = await Promise.all([
    getSetups(ids),
    listMovies(),
    // A week further back too, for the movie each screen played last.
    query<Slot>(
      `SELECT theatre_id, date::text AS day, screen_id, slot_key, movie_id, time, reason IS NULL AS ran FROM exhibitor_shows
        WHERE theatre_id = ANY($1) AND date >= $2 ORDER BY date, time NULLS FIRST`,
      [ids, addDays(from, -LOOK_BACK)]
    ),
    query<{ theatre_id: string; day: string }>("SELECT theatre_id, date::text AS day FROM exhibitor_days WHERE theatre_id = ANY($1) AND date >= $2", [ids, from]),
    query<{ theatre_id: string; first: string }>("SELECT theatre_id, MIN(date)::text AS first FROM exhibitor_shows WHERE theatre_id = ANY($1) GROUP BY 1", [ids]),
  ]);
  const taken = new Set(entered.map((r) => `${r.theatre_id}|${r.day}|${slotId(r.screen_id, r.slot_key)}`));
  const shut = new Set(closed.map((r) => `${r.theatre_id}|${r.day}`));
  const firstAt = new Map(firsts.map((r) => [r.theatre_id, r.first]));
  const played = entered.filter((r) => r.ran);
  /** The movie of the last show that ran on this screen before this one. */
  const lastOn = (theatreId: string, screenId: string, date: string, time: string) =>
    played.findLast((r) => r.theatre_id === theatreId && r.screen_id === screenId && (r.day < date || (r.day === date && (r.time ?? "") <= time)))?.movie_id;
  const now = clockInIndia();
  const shows = [];
  for (let date = from; date <= today; date = addDays(date, 1)) {
    const running = movies.filter((m) => m.status === "running" && !opensLater(m, date)).map((m) => ({ id: m.id, name: m.name }));
    if (!running.length) continue;
    for (const t of theatres) {
      if (shut.has(`${t.id}|${date}`) || (date < today && (firstAt.get(t.id) ?? today) > date)) continue;
      for (const screen of t.screens) {
        for (const x of setups.get(t.id)?.timings ?? []) {
          if (taken.has(`${t.id}|${date}|${slotId(screen.id, x.key)}`) || (date === today && x.time > now)) continue;
          const last = lastOn(t.id, screen.id, date, x.time);
          const movie = running.find((m) => m.id === last) ?? (running.length === 1 ? running[0] : null);
          shows.push({
            theatreId: t.id,
            theatreName: t.name,
            date,
            screenId: screen.id,
            screenName: screen.name,
            slotKey: x.key,
            label: x.label,
            time: x.time,
            /** The movie it most likely was, or null for the manager to choose. */
            movieId: movie?.id ?? null,
            movieName: movie?.name ?? null,
          });
        }
      }
    }
  }
  shows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.theatreName.localeCompare(b.theatreName));
  return { shows: shows.slice(0, MOST_TO_FILL), count: shows.length };
}

/** A day at each of their theatres, today unless another is asked for: what's waiting for them, and the movies entered so far. */
export async function phoneToday(user: PhoneUser, day?: string | null) {
  const today = todayInIndia();
  const date = day ? isoDate(day) : today;
  const theatres = (await theatresOf(user)).sort((a, b) => a.name.localeCompare(b.name));
  const admin = user.role === "admin";
  const [days, toDo, [count], toFill] = await Promise.all([
    daysAt(theatres, date),
    showsToDo(theatres, admin ? ["SUBMITTED", "DID_NOT_RUN"] : ["SENT_BACK"]),
    admin ? query<{ n: string }>("SELECT COUNT(*) AS n FROM exhibitor_shows WHERE status IN ('SUBMITTED', 'DID_NOT_RUN') AND theatre_id = ANY($1)", [theatres.map((t) => t.id)]) : [{ n: "0" }],
    admin ? { shows: [], count: 0 } : showsToFill(theatres, today),
  ]);
  return {
    today,
    /** The day shown. */
    date,
    /** For a manager: shows an admin sent back, from any day. */
    sentBack: admin ? [] : toDo,
    /** For an admin: the oldest shows waiting for approval, and how many there are in all. */
    waiting: admin ? toDo : [],
    waitingCount: Number(count.n),
    /** For a manager: shows that have started and aren't entered yet, on any of the last few days, whichever day is shown. */
    toEnter: toFill.shows,
    toEnterCount: toFill.count,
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

/** The seat classes a new show of this movie starts with, at the admin's prices. */
export async function phoneTickets(user: PhoneUser, theatreId: string, movieId: string) {
  await reach(user, theatreId);
  const [tickets, setup] = await Promise.all([startingTicketsAt(theatreId, movieId), getSetup(theatreId)]);
  return { tickets, parking: setup.parking };
}

export async function phoneSaveShow(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return saveShow(theatreId, enterer(user), body);
}

export async function phoneRemoveShow(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return removeShow(theatreId, enterer(user), body);
}

/** An admin approving shows, sending them back or reopening them. */
export async function phoneDecide(user: PhoneUser, body: Record<string, unknown>) {
  if (user.role !== "admin") throw new Problem("Only an admin can approve shows.", 403);
  return decideShows(body, user.id);
}

/** Says every show of the day is in. A show time left empty had no show. */
export async function phoneCloseDay(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  const view = await phoneDay(user, theatreId, String(body.date ?? ""));
  const back = view.screens.flatMap((s) => s.shows).filter((s) => s.status === "SENT_BACK").length;
  if (back) throw new Problem(`${back} ${back === 1 ? "show was" : "shows were"} sent back. Correct ${back === 1 ? "it" : "them"} first.`);
  await query(
    `INSERT INTO exhibitor_days (theatre_id, date, closed_at, closed_by) VALUES ($1,$2,now(),$3)
     ON CONFLICT (theatre_id, date) DO UPDATE SET closed_at = now(), closed_by = EXCLUDED.closed_by`,
    [theatreId, view.date, enterer(user).name]
  );
  return { ok: true };
}

/** A theatre's days, newest first. */
export async function phoneHistory(user: PhoneUser, theatreId: string) {
  await reach(user, theatreId);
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
    days: rows.map((r) => ({
      date: r.day,
      ...totalsFrom(r),
      shows: Number(r.shows),
      closed: closedDays.has(r.day),
      status: r.back ? "SENT_BACK" : r.approved ? "APPROVED" : "PENDING",
      movies: r.movies.map((m) => ({ name: m.name, dayName: dayName(r.day, m.releaseOn) })),
    })),
  };
}
