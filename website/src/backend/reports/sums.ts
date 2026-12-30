import { addDays, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { ONLINE_SUMS, onlineFrom, type OnlineSums } from "@/backend/shows/common";
import { listMovies } from "@/backend/movies";
import { listTheatres } from "@/backend/theatres";
import { CANTEEN_GST, PARKING_GST } from "@/shared/gst";
import { round2 } from "@/shared/money";
import { isRegion, isState, REGIONS, regionsIn, stateOf, type Region, type State } from "@/shared/regions";
import { isView, VIEWS, type View } from "@/shared/reports";

// Reports: every show between two dates, added up by state, region, theatre or movie.
// Each show counts as soon as it's entered, approved or not; waiting says how many aren't approved yet.

const MOST_DAYS = 731;

export type Ask = { from: string; to: string; state: State | null; region: Region | null; theatreId: string | null; movieId: string | null };

/** What a set of shows adds up to. Amounts include their GST, as they were entered. */
export type Totals = {
  shows: number;
  /** Shows not approved yet: waiting, or sent back. */
  waiting: number;
  sold: number;
  /** Seats the shows had, and tickets sold at them. A show at a screen with no seats set is in neither. */
  seats: number;
  seated: number;
  gross: number;
  ticketGst: number;
  /** Ticket money less its GST and the maintenance charge. */
  nett: number;
  canteen: number;
  canteenGst: number;
  parking: number;
  parkingGst: number;
  other: number;
  gst: number;
  collected: number;
  online: number;
  /** Where that came in. The four add up to it. */
  onlineEdc: number;
  onlineViben: number;
  onlineZomato: number;
  onlineOther: number;
  /** Collected less what was paid online. */
  cash: number;
};

export type ReportRow = Totals & { key: string; name: string; detail: string; theatres: number; movies: number };

/** One theatre's shows of one movie: the smallest piece every view is made from. */
type Piece = Omit<Totals, "gst" | "collected" | "cash"> & {
  theatreId: string;
  movieId: string;
  theatre: string;
  place: string;
  removed: boolean;
  region: Region | null;
  movie: string;
  language: string;
};

const one = (v: string | null, check: (v: string) => boolean, what: string) => {
  if (!v) return null;
  if (!check(v)) throw new Problem(`Choose one of the ${what}.`);
  return v;
};

/** Reads the dates and filters from the address. Without dates, it's this month so far. */
export function readAsk(q: URLSearchParams): Ask {
  const today = todayInIndia();
  const asked = q.get("to") ? isoDate(q.get("to")) : today;
  const to = asked > today ? today : asked;
  const from = q.get("from") ? isoDate(q.get("from")) : `${to.slice(0, 8)}01`;
  if (from > to) throw new Problem("The first day can't be after the last.");
  if (addDays(from, MOST_DAYS - 1) < to) throw new Problem("Choose at most two years.");
  return {
    from,
    to,
    state: one(q.get("state"), isState, "states") as State | null,
    region: one(q.get("region"), isRegion, "regions") as Region | null,
    theatreId: q.get("theatreId") || null,
    movieId: q.get("movieId") || null,
  };
}

export const readView = (v: string | null): View => (v === null || v === "" ? "state" : isView(v) ? v : "state");

type PieceRow = Record<
  "theatre_id" | "movie_id" | "shows" | "waiting" | "sold" | "seats" | "seated" | "gross" | "ticket_gst" | "nett" | "canteen" | "canteen_gst" | "parking" | "parking_gst" | "other" | keyof OnlineSums,
  string
>;

async function loadPieces(ask: Ask) {
  const [rows, theatres, movies] = await Promise.all([
    query<PieceRow>(
      `SELECT s.theatre_id, s.movie_id,
              COUNT(*) FILTER (WHERE s.reason IS NULL) AS shows,
              COUNT(*) FILTER (WHERE s.status IN ('SUBMITTED', 'DID_NOT_RUN', 'SENT_BACK')) AS waiting,
              COALESCE(SUM(a.n), 0) AS sold,
              COALESCE(SUM(s.seats) FILTER (WHERE s.reason IS NULL), 0) AS seats,
              COALESCE(SUM(a.n) FILTER (WHERE s.reason IS NULL AND s.seats > 0), 0) AS seated,
              SUM(s.ticket_total) AS gross, SUM(s.ticket_gst) AS ticket_gst, SUM(s.ticket_nett) AS nett,
              SUM(s.canteen_total) AS canteen, SUM(ROUND(s.canteen_total * ${CANTEEN_GST} / ${100 + CANTEEN_GST}, 2)) AS canteen_gst,
              SUM(s.parking_total) AS parking, SUM(ROUND(s.parking_total * ${PARKING_GST} / ${100 + PARKING_GST}, 2)) AS parking_gst,
              SUM(s.other_total) AS other, ${ONLINE_SUMS}
         FROM exhibitor_shows s
         -- Tickets sold on the show.
         CROSS JOIN LATERAL (SELECT COALESCE(SUM(NULLIF(l ->> 'qty', '')::numeric), 0) AS n FROM jsonb_array_elements(s.tickets) l) a
        WHERE s.date >= $1 AND s.date <= $2
        GROUP BY 1, 2`,
      [ask.from, ask.to]
    ),
    listTheatres({ withDeleted: true }),
    listMovies(),
  ]);
  const theatreOf = new Map(theatres.map((t) => [t.id, t]));
  const movieOf = new Map(movies.map((m) => [m.id, m]));
  const pieces: Piece[] = rows.map((r) => {
    const t = theatreOf.get(r.theatre_id);
    const m = movieOf.get(r.movie_id);
    const n = (k: keyof PieceRow) => round2(Number(r[k] ?? 0));
    const by = onlineFrom(r);
    return {
      theatreId: r.theatre_id,
      movieId: r.movie_id,
      theatre: t?.name ?? "A removed theatre",
      place: t ? [...new Set([t.centre, t.district].filter(Boolean))].join(", ") : "",
      removed: t?.removed ?? true,
      region: t?.region ?? null,
      movie: m?.name ?? "A removed movie",
      language: m?.language ?? "",
      shows: Number(r.shows),
      waiting: Number(r.waiting),
      sold: Number(r.sold),
      seats: Number(r.seats),
      seated: Number(r.seated),
      gross: n("gross"),
      ticketGst: n("ticket_gst"),
      nett: n("nett"),
      canteen: n("canteen"),
      canteenGst: n("canteen_gst"),
      parking: n("parking"),
      parkingGst: n("parking_gst"),
      other: n("other"),
      online: n("online"),
      onlineEdc: by.edc,
      onlineViben: by.viben,
      onlineZomato: by.zomato,
      onlineOther: by.other,
    };
  });
  return { pieces, theatres, movies };
}

const inside = (ask: Ask) => (p: Piece) =>
  (!ask.state || (p.region !== null && regionsIn(ask.state).includes(p.region))) &&
  (!ask.region || p.region === ask.region) &&
  (!ask.theatreId || p.theatreId === ask.theatreId) &&
  (!ask.movieId || p.movieId === ask.movieId);

function add(list: Piece[]): Totals {
  const sum = (k: keyof Piece) => round2(list.reduce((n, p) => n + (p[k] as number), 0));
  const t = {
    shows: sum("shows"),
    waiting: sum("waiting"),
    sold: sum("sold"),
    seats: sum("seats"),
    seated: sum("seated"),
    gross: sum("gross"),
    ticketGst: sum("ticketGst"),
    nett: sum("nett"),
    canteen: sum("canteen"),
    canteenGst: sum("canteenGst"),
    parking: sum("parking"),
    parkingGst: sum("parkingGst"),
    other: sum("other"),
    online: sum("online"),
    onlineEdc: sum("onlineEdc"),
    onlineViben: sum("onlineViben"),
    onlineZomato: sum("onlineZomato"),
    onlineOther: sum("onlineOther"),
  };
  const collected = round2(t.gross + t.canteen + t.parking + t.other);
  return { ...t, gst: round2(t.ticketGst + t.canteenGst + t.parkingGst), collected, cash: round2(collected - t.online) };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The pieces added up one row per state, region, theatre or movie. */
function rowsBy(view: View, pieces: Piece[]): ReportRow[] {
  const keyOf = (p: Piece) =>
    view === "state" ? (p.region ? stateOf(p.region) : "") : view === "region" ? (p.region ?? "") : view === "theatre" ? p.theatreId : p.movieId;
  const groups = new Map<string, Piece[]>();
  for (const p of pieces) groups.set(keyOf(p), [...(groups.get(keyOf(p)) ?? []), p]);
  const rows = [...groups].map(([key, list]): ReportRow => {
    const p = list[0];
    const theatres = new Set(list.map((x) => x.theatreId)).size;
    const movies = new Set(list.map((x) => x.movieId)).size;
    const regions = new Set(list.map((x) => x.region)).size;
    const [name, detail] =
      view === "state"
        ? [key || "A removed theatre", `${plural(regions, "region")}, ${plural(theatres, "theatre")}`]
        : view === "region"
          ? [key || "A removed theatre", `${key ? `${stateOf(key)}, ` : ""}${plural(theatres, "theatre")}`]
          : view === "theatre"
            ? [p.theatre, [...new Set([...p.place.split(", "), p.region ?? "", p.removed ? "deleted" : ""])].filter(Boolean).join(", ")]
            : [p.movie, [p.language, plural(theatres, "theatre")].filter(Boolean).join(", ")];
    return { key, name, detail, theatres, movies, ...add(list) };
  });
  // States and regions in their usual order; theatres and movies by what they collected.
  const order = (r: ReportRow) => (view === "state" ? ["Telangana", "Andhra Pradesh"].indexOf(r.name) : REGIONS.indexOf(r.name as Region));
  return view === "state" || view === "region"
    ? rows.sort((a, b) => (order(a) < 0 ? 99 : order(a)) - (order(b) < 0 ? 99 : order(b)))
    : rows.sort((a, b) => b.collected - a.collected || a.name.localeCompare(b.name));
}

/** One view of the shows, with what the filters can be set to. */
export async function report(ask: Ask, view: View) {
  const { pieces, theatres, movies } = await loadPieces(ask);
  const kept = pieces.filter(inside(ask));
  const had = new Set(pieces.map((p) => p.theatreId));
  return {
    ask,
    view,
    today: todayInIndia(),
    rows: rowsBy(view, kept),
    total: add(kept),
    /** For the filters: theatres still in use and any deleted one with shows on these days, and every movie. */
    theatres: theatres
      .filter((t) => !t.removed || had.has(t.id))
      .map((t) => ({ id: t.id, name: t.name, region: t.region, removed: t.removed }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    movies: movies.map((m) => ({ id: m.id, name: m.name })),
  };
}
export type Report = Awaited<ReturnType<typeof report>>;

/** Every view at once, for the Excel file. */
export async function everyView(ask: Ask) {
  const { pieces, theatres, movies } = await loadPieces(ask);
  const kept = pieces.filter(inside(ask));
  const name = {
    theatre: theatres.find((t) => t.id === ask.theatreId)?.name ?? null,
    movie: movies.find((m) => m.id === ask.movieId)?.name ?? null,
  };
  return { ask, name, total: add(kept), views: VIEWS.map((view) => ({ view, rows: rowsBy(view, kept) })) };
}
export type EveryView = Awaited<ReturnType<typeof everyView>>;
