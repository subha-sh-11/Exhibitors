import crypto from "crypto";
import type { PoolClient } from "pg";
import { todayInIndia } from "@/backend/core/days";
import { changeMoney, query } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { termsText, workOut, type DayCollection, type Terms, type Working } from "@/shared/deals";
import { round2 } from "@/shared/money";

// Bookings: which distributor's movie plays at which theatre, on what terms, and what it collected.

const MAX_WEEKS = 30;

function readPercent(v: unknown, what: string) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new Problem(`${what} must be between 0 and 100.`);
  return round2(n);
}

export function readTerms(input: unknown): Terms {
  const t = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const terms: Terms = {
    kind: "share",
    weekShares: [],
    guarantee: 0,
    rent: 0,
    rentPer: "week",
    fixed: 0,
    gstRate: readPercent(t.gstRate === "" || t.gstRate == null ? 0 : t.gstRate, "GST on film hire"),
  };
  if (t.kind === "share") {
    const shares = Array.isArray(t.weekShares) ? t.weekShares : [];
    if (!shares.length) throw new Problem("Enter the distributor's share for week 1.");
    if (shares.length > MAX_WEEKS) throw new Problem(`At most ${MAX_WEEKS} weeks.`);
    terms.weekShares = shares.map((s, i) => readPercent(s, `The share for week ${i + 1}`));
    terms.guarantee = readMoney(t.guarantee, "The minimum guarantee");
  } else if (t.kind === "rent") {
    terms.kind = "rent";
    terms.rent = readMoney(t.rent, "The theatre rent");
    terms.rentPer = t.rentPer === "day" ? "day" : "week";
    if (!terms.rent) throw new Problem("Enter the theatre rent.");
  } else if (t.kind === "fixed") {
    terms.kind = "fixed";
    terms.fixed = readMoney(t.fixed, "The fixed hire");
    if (!terms.fixed) throw new Problem("Enter the fixed hire.");
  } else {
    throw new Problem("Choose the kind of deal.");
  }
  return terms;
}

/** Adds a line to a distributor's list of changes. */
export const logMoney = (client: PoolClient, distributorId: string, what: string, who: string) =>
  client.query("INSERT INTO exhibitor_money_log (distributor_id, what, who) VALUES ($1,$2,$3)", [distributorId, what, who]);

// ---- Where a movie can be entered ----

export type Run = { movieId: string; theatreId: string; startsOn: string; endsOn: string | null };

export async function movieRuns(movieId?: string): Promise<Run[]> {
  const rows = await query<{ movie_id: string; theatre_id: string; starts_on: string; ends_on: string | null }>(
    `SELECT movie_id, theatre_id, starts_on::text AS starts_on, ends_on::text AS ends_on FROM exhibitor_bookings
      ${movieId ? "WHERE movie_id = $1" : ""}`,
    movieId ? [movieId] : []
  );
  return rows.map((r) => ({ movieId: r.movie_id, theatreId: r.theatre_id, startsOn: r.starts_on, endsOn: r.ends_on }));
}

/** A movie with bookings plays only where and when it's booked. One with none can play anywhere. */
export function bookedHere(runs: Run[], movieId: string, theatreId: string, date: string): boolean {
  const own = runs.filter((r) => r.movieId === movieId);
  return !own.length || own.some((r) => r.theatreId === theatreId && r.startsOn <= date && (!r.endsOn || r.endsOn >= date));
}

// ---- The office's bookings ----

export type Booking = Run & {
  id: string;
  distributorId: string;
  distributorName: string;
  movieName: string;
  theatreName: string;
  theatrePlace: string;
  terms: Terms;
  termsText: string;
  note: string;
  working: Working;
};

type Row = {
  id: string;
  distributor_id: string;
  distributor: string;
  movie_id: string;
  movie: string;
  theatre_id: string;
  theatre: string | null;
  centre: string | null;
  starts_on: string;
  ends_on: string | null;
  terms: Terms;
  note: string;
};

type Filter = { id?: string; distributorId?: string; movieId?: string };

type Loaded = {
  booking: Booking;
  /** Days the office typed a figure for. */
  days: DayCollection[];
  /** What the shows' tickets come to, for every day that has any. */
  fromShows: DayCollection[];
};

/** The maintenance charge in a day's tickets, before its GST. */
const mcOf = (d: DayCollection | undefined) => (d ? round2(d.gross - d.gst - d.nett) : 0);

/**
 * A day's collection is what its shows' tickets add up to, so the film hire moves as soon as a
 * show is sent. A figure the office typed for the day replaces it.
 */
async function load(filter: Filter): Promise<Loaded[]> {
  const args = [filter.id ?? null, filter.distributorId ?? null, filter.movieId ?? null];
  const where =
    "($1::text IS NULL OR b.id = $1) AND ($2::text IS NULL OR b.distributor_id = $2) AND ($3::text IS NULL OR b.movie_id = $3)";
  type Day = { booking_id: string; date: string; gross: string; gst: string; nett: string };
  const [rows, collected, sold] = await Promise.all([
    query<Row>(
      `SELECT b.id, b.distributor_id, d.name AS distributor, b.movie_id, m.name AS movie, b.theatre_id, t.theatre, t.centre,
              b.starts_on::text AS starts_on, b.ends_on::text AS ends_on, b.terms, b.note
         FROM exhibitor_bookings b
         JOIN exhibitor_distributors d ON d.id = b.distributor_id
         JOIN movies m ON m.id = b.movie_id
         LEFT JOIN theatres t ON t.id::text = b.theatre_id
        WHERE ${where} ORDER BY b.starts_on DESC, m.name, t.theatre, b.id`,
      args
    ),
    query<Day>(
      `SELECT c.booking_id, c.date::text AS date, c.gross, c.gst, c.gross - c.gst AS nett FROM exhibitor_collections c
         JOIN exhibitor_bookings b ON b.id = c.booking_id WHERE ${where} ORDER BY c.date`,
      args
    ),
    query<Day>(
      `SELECT b.id AS booking_id, s.date::text AS date, SUM(s.ticket_total) AS gross, SUM(s.ticket_gst) AS gst, SUM(s.ticket_nett) AS nett
         FROM exhibitor_bookings b
         JOIN exhibitor_shows s ON s.movie_id = b.movie_id AND s.theatre_id = b.theatre_id
          AND s.date >= b.starts_on AND (b.ends_on IS NULL OR s.date <= b.ends_on)
        WHERE ${where} GROUP BY 1, 2 HAVING SUM(s.ticket_total) > 0 ORDER BY 2`,
      args
    ),
  ]);
  const byBooking = (list: Day[]) => {
    const out = new Map<string, DayCollection[]>();
    for (const c of list) out.set(c.booking_id, [...(out.get(c.booking_id) ?? []), { date: c.date, gross: Number(c.gross), gst: Number(c.gst), nett: Number(c.nett) }]);
    return out;
  };
  const [typed, shown] = [byBooking(collected), byBooking(sold)];
  const today = todayInIndia();
  return rows.map((r) => {
    const fromShows = shown.get(r.id) ?? [];
    // A typed figure has no maintenance charge of its own, so the day's tickets say how much to take out.
    const days = (typed.get(r.id) ?? []).map((d) => ({ ...d, nett: round2(d.nett - mcOf(fromShows.find((s) => s.date === d.date))) }));
    const used = [...days, ...fromShows.filter((s) => !days.some((d) => d.date === s.date))];
    return {
      days,
      fromShows,
      booking: {
        id: r.id,
        distributorId: r.distributor_id,
        distributorName: r.distributor,
        movieId: r.movie_id,
        movieName: r.movie,
        theatreId: r.theatre_id,
        theatreName: r.theatre ?? "",
        theatrePlace: r.centre ?? "",
        startsOn: r.starts_on,
        endsOn: r.ends_on,
        terms: r.terms,
        termsText: termsText(r.terms),
        note: r.note,
        working: workOut(r.terms, r.starts_on, used, today),
      },
    };
  });
}

export const listBookings = async (filter: Filter = {}): Promise<Booking[]> => (await load(filter)).map((b) => b.booking);

/** One booking, with each day's collection and how many shows were entered that day. */
export async function getBooking(id: string) {
  const [found] = await load({ id });
  if (!found) throw new Problem("That booking doesn't exist.", 404);
  const { booking, days, fromShows } = found;
  const shows = await query<{ date: string; n: string }>(
    `SELECT date::text AS date, COUNT(*) AS n FROM exhibitor_shows
      WHERE movie_id = $1 AND theatre_id = $2 AND reason IS NULL AND date >= $3 AND ($4::date IS NULL OR date <= $4) GROUP BY 1`,
    [booking.movieId, booking.theatreId, booking.startsOn, booking.endsOn]
  );
  const showsOn: Record<string, number> = Object.fromEntries(shows.map((s) => [s.date, Number(s.n)]));
  return { booking, days, fromShows, shows: showsOn, today: todayInIndia() };
}
export type BookingDetail = Awaited<ReturnType<typeof getBooking>>;

function readDates(body: Record<string, unknown>) {
  if (!body.startsOn) throw new Problem("Choose the booking's first day.");
  const startsOn = isoDate(body.startsOn);
  const endsOn = body.endsOn ? isoDate(body.endsOn) : null;
  if (endsOn && endsOn < startsOn) throw new Problem("The last day can't be before the first day.");
  return { startsOn, endsOn };
}

/** Two bookings of a movie at a theatre can't share a day, or its collection would belong to both. */
async function checkOverlap(
  client: PoolClient,
  b: { movieId: string; theatreId: string; startsOn: string; endsOn: string | null; id: string | null }
) {
  const { rows } = await client.query<{ theatre: string | null; name: string }>(
    `SELECT t.theatre, d.name FROM exhibitor_bookings b JOIN exhibitor_distributors d ON d.id = b.distributor_id
       LEFT JOIN theatres t ON t.id::text = b.theatre_id
      WHERE b.movie_id = $1 AND b.theatre_id = $2 AND ($5::text IS NULL OR b.id <> $5)
        AND b.starts_on <= COALESCE($4::date, 'infinity') AND COALESCE(b.ends_on, 'infinity') >= $3::date LIMIT 1`,
    [b.movieId, b.theatreId, b.startsOn, b.endsOn, b.id]
  );
  if (rows[0]) {
    throw new Problem(`${rows[0].theatre ?? "That theatre"} already has this movie from ${rows[0].name} on some of these days.`, 409);
  }
}

/** Books a movie at one or more theatres on the same terms. Either every theatre is booked or none is. */
export async function addBookings(body: Record<string, unknown>, by: string): Promise<{ ids: string[] }> {
  const terms = readTerms(body.terms);
  const { startsOn, endsOn } = readDates(body);
  const note = words(body.note, 500);
  const theatreIds = Array.isArray(body.theatreIds) ? [...new Set(body.theatreIds.map(String))] : [];
  if (!theatreIds.length) throw new Problem("Choose at least one theatre.");
  return changeMoney(async (client) => {
    const distributor = (
      await client.query("SELECT id, active FROM exhibitor_distributors WHERE id = $1 AND removed_at IS NULL", [String(body.distributorId ?? "")])
    ).rows[0];
    if (!distributor) throw new Problem("Choose the distributor.");
    if (!distributor.active) throw new Problem("This distributor is switched off. Switch them on to book from them.");
    const movie = (await client.query("SELECT id, name FROM movies WHERE id = $1", [String(body.movieId ?? "")])).rows[0];
    if (!movie) throw new Problem("Choose the movie.");
    const theatres = (await client.query("SELECT id::text AS id, theatre FROM theatres WHERE id::text = ANY($1) AND removed_at IS NULL", [theatreIds])).rows;
    if (theatres.length !== theatreIds.length) throw new Problem("One of those theatres doesn't exist any more. Refresh and try again.");
    const ids: string[] = [];
    for (const t of theatres) {
      await checkOverlap(client, { movieId: movie.id, theatreId: t.id, startsOn, endsOn, id: null });
      const id = "book-" + crypto.randomBytes(6).toString("hex");
      await client.query(
        `INSERT INTO exhibitor_bookings (id, distributor_id, movie_id, theatre_id, starts_on, ends_on, terms, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, distributor.id, movie.id, t.id, startsOn, endsOn, JSON.stringify(terms), note, by]
      );
      const dates = `from ${startsOn}${endsOn ? ` to ${endsOn}` : ""}`;
      await logMoney(client, distributor.id, `Booked ${movie.name} at ${t.theatre} ${dates}: ${termsText(terms)}, GST ${terms.gstRate}%`, by);
      ids.push(id);
    }
    return { ids };
  });
}

type Held = {
  id: string;
  distributor_id: string;
  movie_id: string;
  movie: string;
  theatre_id: string;
  theatre: string | null;
  starts_on: string;
  ends_on: string | null;
  terms: Terms;
};
async function hold(client: PoolClient, id: string): Promise<Held> {
  const { rows } = await client.query<Held>(
    `SELECT b.id, b.distributor_id, b.movie_id, m.name AS movie, b.theatre_id, t.theatre,
            b.starts_on::text AS starts_on, b.ends_on::text AS ends_on, b.terms
       FROM exhibitor_bookings b JOIN movies m ON m.id = b.movie_id LEFT JOIN theatres t ON t.id::text = b.theatre_id WHERE b.id = $1`,
    [id]
  );
  if (!rows[0]) throw new Problem("That booking doesn't exist.", 404);
  return rows[0];
}
const nameOf = (b: Held) => `${b.movie} at ${b.theatre ?? "a theatre"}`;

/** Changes a booking's dates, terms or note. Its hire is worked out again from the first day. */
export async function changeBooking(id: string, body: Record<string, unknown>, by: string) {
  const terms = readTerms(body.terms);
  const { startsOn, endsOn } = readDates(body);
  await changeMoney(async (client) => {
    const b = await hold(client, id);
    await checkOverlap(client, { movieId: b.movie_id, theatreId: b.theatre_id, startsOn, endsOn, id });
    const { rows } = await client.query<{ date: string }>(
      `SELECT date::text AS date FROM exhibitor_collections
        WHERE booking_id = $1 AND (date < $2 OR ($3::date IS NOT NULL AND date > $3)) ORDER BY date LIMIT 1`,
      [id, startsOn, endsOn]
    );
    if (rows[0]) throw new Problem(`The collection for ${rows[0].date} would fall outside these dates. Clear it first.`, 409);
    await client.query("UPDATE exhibitor_bookings SET starts_on=$2, ends_on=$3, terms=$4, note=$5 WHERE id=$1", [
      id,
      startsOn,
      endsOn,
      JSON.stringify(terms),
      words(body.note, 500),
    ]);
    const was = `${b.starts_on} to ${b.ends_on ?? "open"}, ${termsText(b.terms)}, GST ${b.terms.gstRate}%`;
    const now = `${startsOn} to ${endsOn ?? "open"}, ${termsText(terms)}, GST ${terms.gstRate}%`;
    if (was !== now) await logMoney(client, b.distributor_id, `Changed ${nameOf(b)}. Was ${was}. Now ${now}`, by);
  });
  return getBooking(id);
}

export async function deleteBooking(id: string, by: string) {
  await changeMoney(async (client) => {
    const b = await hold(client, id);
    for (const [table, what] of [
      ["exhibitor_collections", "collections"],
      ["exhibitor_distributor_payments", "payments"],
    ]) {
      if ((await client.query(`SELECT 1 FROM ${table} WHERE booking_id = $1 LIMIT 1`, [id])).rowCount) {
        throw new Problem(`This booking has ${what}, so it can't be deleted. Set its last day instead.`, 409);
      }
    }
    const sold = await client.query(
      `SELECT 1 FROM exhibitor_shows WHERE movie_id = $1 AND theatre_id = $2 AND ticket_total > 0
          AND date >= $3 AND ($4::date IS NULL OR date <= $4) LIMIT 1`,
      [b.movie_id, b.theatre_id, b.starts_on, b.ends_on]
    );
    if (sold.rowCount) throw new Problem("Shows have sold tickets under this booking, so it can't be deleted. Set its last day instead.", 409);
    await client.query("DELETE FROM exhibitor_bookings WHERE id = $1", [id]);
    await logMoney(client, b.distributor_id, `Deleted the booking of ${nameOf(b)} from ${b.starts_on}`, by);
  });
}

/** Saves the office's own figures for some days. A day sent with no gross goes back to what its shows add up to. */
export async function saveCollections(id: string, body: Record<string, unknown>, by: string) {
  const sent = Array.isArray(body.days) ? (body.days as Record<string, unknown>[]) : [];
  if (!sent.length || sent.length > 400) throw new Problem("Enter at least one day's collection.");
  const today = todayInIndia();
  const days = sent.map((d) => {
    const date = isoDate(d?.date);
    const empty = d.gross === "" || d.gross === null || d.gross === undefined;
    const gross = readMoney(d.gross, `The gross for ${date}`);
    const gst = readMoney(d.gst, `The GST for ${date}`);
    if (empty && gst) throw new Problem(`Enter the gross for ${date}.`);
    if (gst > gross) throw new Problem(`The GST for ${date} is more than its gross.`);
    if (date > today) throw new Problem("You can't enter a collection for a day that hasn't come yet.");
    return { date, gross, gst, empty };
  });
  await changeMoney(async (client) => {
    const b = await hold(client, id);
    for (const d of days) {
      if (d.date < b.starts_on || (b.ends_on && d.date > b.ends_on)) throw new Problem(`${d.date} is outside this booking.`);
      const { rows } = await client.query<{ gross: string; gst: string }>(
        "SELECT gross, gst FROM exhibitor_collections WHERE booking_id = $1 AND date = $2",
        [id, d.date]
      );
      const old = rows[0];
      if (d.empty ? !old : old && Number(old.gross) === d.gross && Number(old.gst) === d.gst) continue;
      if (d.empty) {
        await client.query("DELETE FROM exhibitor_collections WHERE booking_id = $1 AND date = $2", [id, d.date]);
      } else {
        await client.query(
          `INSERT INTO exhibitor_collections (booking_id, date, gross, gst, updated_by) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (booking_id, date) DO UPDATE SET gross = EXCLUDED.gross, gst = EXCLUDED.gst,
             updated_at = now(), updated_by = EXCLUDED.updated_by`,
          [id, d.date, d.gross, d.gst, by]
        );
      }
      const now = d.empty ? "back to the shows' own tickets" : `gross ${d.gross.toFixed(2)}, GST ${d.gst.toFixed(2)}`;
      const was = old ? ` (was gross ${old.gross}, GST ${old.gst})` : "";
      await logMoney(client, b.distributor_id, `${nameOf(b)}, ${d.date}: ${now}${was}`, by);
    }
  });
  return getBooking(id);
}
