import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { listTheatres } from "@/backend/theatres";
import { showTotals } from "@/shared/lines";
import { salesOf, SHOW, SHOW_FROM, SUMS, totalsFrom, totalsOf, type ShowRow, type Sums } from "./common";

// Shows as an admin sees them: what came in, and approving a show or sending it back.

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

/** Income between two dates, added up by day, movie, theatre and region. */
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
  const [days, movies, theatres, regions, [full]] = await Promise.all([
    by("s.date::text", "NULL::text", "1"),
    by("s.movie_id", "m.name", most),
    by("s.theatre_id", "t.theatre", most),
    by("COALESCE(t.region, '')", "COALESCE(t.region, 'A removed theatre')", most),
    query<{ sold: string; seats: string; seated: string }>(
      `SELECT COALESCE(SUM(a.n), 0) AS sold,
              COALESCE(SUM(s.seats) FILTER (WHERE s.reason IS NULL), 0) AS seats,
              COALESCE(SUM(a.n) FILTER (WHERE s.reason IS NULL AND s.seats > 0), 0) AS seated
         FROM exhibitor_shows s
         CROSS JOIN LATERAL (SELECT COALESCE(SUM(NULLIF(l ->> 'qty', '')::numeric), 0) AS n FROM jsonb_array_elements(s.tickets) l) a
        ${where}`,
      args
    ),
  ]);
  return {
    total: {
      shows: days.reduce((n, d) => n + d.shows, 0),
      waiting: days.reduce((n, d) => n + d.waiting, 0),
      ...totalsOf(days),
      sold: Number(full.sold),
      /** Seats in the shows that ran, and tickets sold where the seats are known. */
      seats: Number(full.seats),
      seated: Number(full.seated),
    },
    days,
    movies,
    theatres,
    regions,
  };
}
export type Summary = Awaited<ReturnType<typeof officeSummary>>;
export type SummaryRow = Summary["days"][number];

/** How today is going: which theatres have closed the day, and which have nobody to enter it. */
export async function officeToday() {
  const today = todayInIndia();
  const [theatres, covered, closed, entered] = await Promise.all([
    listTheatres(),
    // A manager who can sign in enters its shows.
    query<{ id: string }>("SELECT DISTINCT m.theatre_id AS id FROM manager_theatres m JOIN managers r ON r.id = m.manager_id AND r.status = 'approved'"),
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

/** Shows between two dates, newest first, with what each sold. */
export async function officeShows(filter: ShowFilter) {
  const { where, args } = whereOf(filter);
  const rows = await query<ShowRow & { theatre_name: string | null; theatre_place: string | null; region: string | null }>(
    `SELECT ${SHOW}, t.theatre AS theatre_name, concat_ws(', ', nullif(t.centre, ''), nullif(t.district, '')) AS theatre_place, t.region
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
      region: r.region ?? "",
      screenName: r.screen_name,
      seats: r.seats,
      movieId: r.movie_id,
      movieName: r.movie_name ?? "",
      status: r.status,
      reason: r.reason,
      note: r.note,
      enteredBy: r.entered_by,
      enteredByPhone: r.manager_phone ?? "",
      decidedBy: r.decider || r.decided_by,
      ...salesOf(r),
      ...showTotals(salesOf(r)),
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
  // Approved shows waiting again, so an admin can correct them.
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
