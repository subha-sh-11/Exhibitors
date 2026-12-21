import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { listTheatres } from "@/backend/theatres";
import { showTotals } from "@/shared/lines";
import { linesOf, SHOW, SHOW_FROM, SUMS, totalsFrom, totalsOf, type ShowRow, type Sums } from "./common";

// Shows as the office sees them: what came in, and approving a show or sending it back.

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
  type Sum = Sums & { key: string; name: string | null; shows: string; waiting: string };
  const by = async (key: string, name: string, order: string) =>
    (
      await query<Sum>(
        `SELECT ${key} AS key, ${name} AS name,
                COUNT(*) FILTER (WHERE s.reason IS NULL) AS shows,
                COUNT(*) FILTER (WHERE s.status IN ('SUBMITTED', 'DID_NOT_RUN')) AS waiting,
                ${SUMS}
           FROM exhibitor_shows s
           LEFT JOIN movies m ON m.id = s.movie_id
           LEFT JOIN theatres t ON t.id::text = s.theatre_id
          ${where} GROUP BY 1, 2 ORDER BY ${order}`,
        args
      )
    ).map((r) => {
      return {
        key: r.key,
        name: r.name ?? "",
        shows: Number(r.shows),
        waiting: Number(r.waiting),
        ...totalsFrom(r),
      };
    });
  const most = "SUM(s.ticket_total + s.canteen_total + s.parking_total + s.other_total) DESC, 2";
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
    // A manager or a representative who can sign in enters its shows.
    query<{ id: string }>(
      `SELECT a.theatre_id::text AS id FROM assignments a JOIN reps r ON r.id = a.rep_id AND r.status = 'approved'
       UNION SELECT m.theatre_id FROM manager_theatres m JOIN reps r ON r.id = m.rep_id AND r.status = 'approved'`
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

/** Shows between two dates, newest first, with every line. Only those who approve get the number of whoever sent it. */
export async function officeShows(filter: ShowFilter, withPhones: boolean) {
  const { where, args } = whereOf(filter);
  const rows = await query<ShowRow & { theatre_name: string | null; theatre_place: string | null }>(
    `SELECT ${SHOW}, t.theatre AS theatre_name, concat_ws(', ', nullif(t.centre, ''), nullif(t.district, '')) AS theatre_place
       FROM ${SHOW_FROM}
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
      /** Where it is: its centre and district. */
      theatrePlace: r.theatre_place ?? "",
      screenName: r.screen_name,
      seats: r.seats,
      movieId: r.movie_id,
      movieName: r.movie_name ?? "",
      status: r.status,
      reason: r.reason,
      note: r.note,
      enteredBy: r.entered_by,
      enteredByPhone: withPhones ? (r.rep_phone ?? "") : "",
      decidedBy: r.decider || r.decided_by,
      ...linesOf(r),
      ...showTotals(linesOf(r)),
    })),
  };
}
export type OfficeShow = Awaited<ReturnType<typeof officeShows>>["shows"][number];

/** Approves shows, or sends them back to the theatre with a note. */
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
    if (!note) throw new Problem("Write a note so the theatre knows what to correct.");
    const rows = await query(
      `UPDATE exhibitor_shows SET status = 'SENT_BACK', decided_by = $2, note = $3
        WHERE id = ANY($1) AND status IN ('SUBMITTED', 'DID_NOT_RUN', 'APPROVED') RETURNING id`,
      [ids, by, note]
    );
    return { changed: rows.length };
  }
  // Approved shows waiting again, so the office can correct them.
  if (body.action === "reopen") {
    const rows = await query(
      `UPDATE exhibitor_shows SET status = CASE WHEN reason IS NULL THEN 'SUBMITTED' ELSE 'DID_NOT_RUN' END, decided_by = NULL, note = NULL
        WHERE id = ANY($1) AND status = 'APPROVED' RETURNING id`,
      [ids]
    );
    return { changed: rows.length };
  }
  throw new Problem("Choose approve or send back.");
}
