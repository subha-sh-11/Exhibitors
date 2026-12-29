import crypto from "crypto";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";

export type MovieStatus = "setting_up" | "running" | "finished";
export type MovieInfo = {
  id: string;
  name: string;
  language: string;
  /** YYYY-MM-DD, or null when the office hasn't set it. */
  releaseOn: string | null;
  status: MovieStatus;
  /** What the sharing rules on the Terms page ask about a movie. */
  isRerelease: boolean;
  isDubbed: boolean;
  /** The day its India-wide collection passed the mark some terms name, or null. */
  nationalFrom: string | null;
};
export type MovieWithIncome = MovieInfo & {
  shows: number;
  ticketTotal: number;
  canteenTotal: number;
  parkingTotal: number;
  otherTotal: number;
  income: number;
};

type Row = { id: string; name: string; language: string; release_on: string | null; status: string; is_rerelease: boolean; is_dubbed: boolean; national_from: string | null };
const STATUSES: MovieStatus[] = ["setting_up", "running", "finished"];
const COLUMNS = "m.id, m.name, m.language, m.release_on::text AS release_on, m.status, m.is_rerelease, m.is_dubbed, m.national_from::text AS national_from";

const movieOf = (r: Row): MovieInfo => ({
  id: r.id,
  name: r.name,
  language: r.language,
  releaseOn: r.release_on,
  status: STATUSES.includes(r.status as MovieStatus) ? (r.status as MovieStatus) : "running",
  isRerelease: r.is_rerelease,
  isDubbed: r.is_dubbed,
  nationalFrom: r.national_from,
});

export async function listMovies(): Promise<MovieInfo[]> {
  return (
    await query<Row>(`SELECT ${COLUMNS} FROM movies m ORDER BY m.release_on DESC NULLS LAST, m.created_at DESC`)
  ).map(movieOf);
}

/** Every movie with what it has earned so far, at every theatre. */
export async function moviesWithIncome(): Promise<MovieWithIncome[]> {
  const rows = await query<Row & { shows: string; tickets: string; canteen: string; parking: string; other: string }>(
    `SELECT ${COLUMNS}, COUNT(s.id) FILTER (WHERE s.reason IS NULL) AS shows,
            COALESCE(SUM(s.ticket_total), 0) AS tickets, COALESCE(SUM(s.canteen_total), 0) AS canteen, COALESCE(SUM(s.parking_total), 0) AS parking,
            COALESCE(SUM(s.other_total), 0) AS other
       FROM movies m LEFT JOIN exhibitor_shows s ON s.movie_id = m.id
      GROUP BY m.id ORDER BY m.release_on DESC NULLS LAST, m.created_at DESC`
  );
  return rows.map((r) => ({
    ...movieOf(r),
    shows: Number(r.shows),
    ticketTotal: Number(r.tickets),
    canteenTotal: Number(r.canteen),
    parkingTotal: Number(r.parking),
    otherTotal: Number(r.other),
    income: Math.round((Number(r.tickets) + Number(r.canteen) + Number(r.parking) + Number(r.other)) * 100) / 100,
  }));
}

export async function getMovie(id: string): Promise<MovieInfo> {
  const [row] = await query<Row>(`SELECT ${COLUMNS} FROM movies m WHERE m.id = $1`, [id]);
  if (!row) throw new Problem("That movie doesn't exist.", 404);
  return movieOf(row);
}

export async function saveMovie(id: string | null, body: Record<string, unknown>, by: string): Promise<MovieInfo> {
  const before = id ? await getMovie(id) : null;
  const pick = (key: string) => (key in body ? body[key] : undefined);
  const name = String(pick("name") ?? before?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name) throw new Problem("Enter the movie's name.");
  const language = String(pick("language") ?? before?.language ?? "").trim().slice(0, 40);
  const asked = pick("releaseOn");
  const releaseOn = asked === undefined ? (before?.releaseOn ?? null) : asked ? isoDate(asked) : null;
  const status = (pick("status") ?? before?.status ?? "running") as MovieStatus;
  if (!STATUSES.includes(status)) throw new Problem("Choose the movie's status.");
  const tick = (key: "isRerelease" | "isDubbed") => (typeof pick(key) === "boolean" ? (pick(key) as boolean) : (before?.[key] ?? false));
  const passed = pick("nationalFrom");
  const nationalFrom = passed === undefined ? (before?.nationalFrom ?? null) : passed ? isoDate(passed) : null;
  const kinds = [tick("isRerelease"), tick("isDubbed"), nationalFrom];
  if (id) {
    await query("UPDATE movies SET name=$2, language=$3, release_on=$4, status=$5, is_rerelease=$6, is_dubbed=$7, national_from=$8 WHERE id=$1", [
      id, name, language, releaseOn, status, ...kinds,
    ]);
    return getMovie(id);
  }
  const newId = "mov-" + crypto.randomBytes(5).toString("hex");
  await query(
    "INSERT INTO movies (id, name, language, release_on, status, created_at, owner_email, is_rerelease, is_dubbed, national_from) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [newId, name, language, releaseOn, status, Date.now(), by, ...kinds]
  );
  return getMovie(newId);
}

/** A movie with shows stays, so its income does too. It can be marked finished instead. */
export async function deleteMovie(id: string) {
  const [{ n }] = await query<{ n: string }>("SELECT COUNT(*) AS n FROM exhibitor_shows WHERE movie_id = $1", [id]);
  if (Number(n)) {
    throw new Problem(`This movie has ${n} ${Number(n) === 1 ? "show" : "shows"} entered, so it can't be deleted. Mark it finished instead.`, 409);
  }
  if ((await query("SELECT 1 FROM exhibitor_bookings WHERE movie_id = $1 LIMIT 1", [id])).length) {
    throw new Problem("This movie has bookings saved from before, so it can't be deleted. Mark it finished instead.", 409);
  }
  await query("DELETE FROM exhibitor_movie_prices WHERE movie_id = $1", [id]);
  await query("DELETE FROM exhibitor_movie_distributors WHERE movie_id = $1", [id]);
  await query("DELETE FROM movies WHERE id = $1", [id]);
}

/** "Premiere" before release, then Day 1, Day 2. Null when there's no release date. */
export function dayName(date: string, releaseOn: string | null): string | null {
  if (!releaseOn) return null;
  const day = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${releaseOn}T12:00:00Z`)) / 86_400_000) + 1;
  return day < 1 ? "Premiere" : `Day ${day}`;
}
