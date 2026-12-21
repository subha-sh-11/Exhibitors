import { ensureTables, query } from "@/backend/core/db";
import { isClock } from "@/backend/core/input";
import { pool } from "@/backend/core/pool";
import { Problem } from "@/backend/core/problem";
import { readCentresList, saveImported, warningsOf, type ImportResult } from "@/backend/theatre-import";
import { EMPTY_LIST, MAX_LINES, readPriceList, STARTER_LIST, type PriceList } from "@/shared/lines";
import { DEFAULT_TIMINGS, type Timing } from "@/shared/timings";

// Theatres, their screens and timings, and the office's price lists.

export type Screen = { id: string; name: string; seats: number };
export type TheatreInfo = {
  id: string;
  name: string;
  centre: string;
  district: string;
  type: "multiplex" | "single";
  screens: Screen[];
};

export { DEFAULT_TIMINGS, type Timing };

const MAX_SCREENS = 40;
const MAX_TIMINGS = 12;
const text = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

type RawScreen = {
  id?: string;
  name?: string | null;
  hfa?: number | string | null;
  /** Full-house ticket money, from the centres list. */
  hfc?: number | string | null;
  slabs?: { rate?: number | string | null; aud?: number | string | null }[];
};
type TheatreRow = {
  id: number;
  theatre: string | null;
  centre: string | null;
  district: string | null;
  type: string | null;
  screens: RawScreen[] | null;
};

// Screens in the centres list have no id, so they're known by their position.
function screenOf(theatreId: number | string, s: RawScreen, i: number): Screen {
  const fromSlabs = (s.slabs ?? []).reduce((n, x) => n + (Number(x.aud) || 0), 0);
  return {
    id: s.id || `${theatreId}-s${i + 1}`,
    name: s.name || `Screen ${i + 1}`,
    seats: Number(s.hfa) || fromSlabs,
  };
}
const theatreOf = (r: TheatreRow): TheatreInfo => ({
  id: String(r.id),
  name: r.theatre ?? "",
  centre: r.centre ?? "",
  district: r.district ?? "",
  type: r.type === "multiplex" ? "multiplex" : "single",
  screens: (r.screens ?? []).map((s, i) => screenOf(r.id, s, i)),
});

const COLUMNS = "id, theatre, centre, district, type, screens";

export async function listTheatres(): Promise<TheatreInfo[]> {
  return (await query<TheatreRow>(`SELECT ${COLUMNS} FROM theatres ORDER BY district, centre, theatre, id`)).map(theatreOf);
}

/** A theatre as the Theatres page lists it: its number in the centres list, ticket prices and full house. */
export type TheatreSummary = TheatreInfo & {
  /** Its number in the centres list it was imported from. */
  no: number | null;
  seats: number;
  /** Ticket money when every seat is sold at its class's rate. 0 when the classes' seats aren't known. */
  fullHouse: number;
  /** The usual ticket prices, highest first. */
  tickets: { item: string; price: number | null }[];
};

type SummaryRow = TheatreRow & {
  sno: number | null;
  hfc_total: string | number | null;
  tickets: { item?: string; price?: number | null }[] | null;
  saved: boolean;
};

export async function listTheatreSummaries(): Promise<TheatreSummary[]> {
  const rows = await query<SummaryRow>(
    `SELECT t.id, t.sno, t.theatre, t.centre, t.district, t.type, t.screens, t.hfc_total,
            e.prices -> 'tickets' AS tickets, e.theatre_id IS NOT NULL AS saved
       FROM theatres t LEFT JOIN exhibitor_theatres e ON e.theatre_id = t.id::text
      ORDER BY t.sno NULLS LAST, t.theatre, t.id`
  );
  return rows.map((r) => {
    const t = theatreOf(r);
    const byScreens = (r.screens ?? []).reduce(
      (n, s) => n + (Number(s.hfc) || (s.slabs ?? []).reduce((m, x) => m + (Number(x.rate) || 0) * (Number(x.aud) || 0), 0)),
      0
    );
    // A theatre whose prices were never saved starts from the starter list, which has none.
    const tickets = (r.saved ? (r.tickets ?? []) : STARTER_LIST.tickets)
      .map((x) => ({ item: String(x.item ?? ""), price: typeof x.price === "number" ? x.price : null }))
      .filter((x) => x.item)
      .sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    return {
      ...t,
      no: r.sno == null ? null : Number(r.sno),
      seats: t.screens.reduce((n, s) => n + s.seats, 0),
      fullHouse: Math.round(Number(r.hfc_total) || byScreens),
      tickets,
    };
  });
}

export async function getTheatre(id: string): Promise<TheatreInfo> {
  const [row] = await query<TheatreRow>(`SELECT ${COLUMNS} FROM theatres WHERE id::text = $1`, [id]);
  if (!row) throw new Problem("That theatre doesn't exist.", 404);
  return theatreOf(row);
}

/** Adds a theatre, or changes one. A screen keeps its id, so its past shows stay with it. */
export async function saveTheatre(id: string | null, body: Record<string, unknown>): Promise<TheatreInfo> {
  const name = text(body.name, 120);
  if (!name) throw new Problem("Enter the theatre's name.");
  const centre = text(body.centre, 80);
  if (!centre) throw new Problem("Enter the theatre's place.");
  const district = text(body.district, 80);
  const type = body.type === "multiplex" ? "multiplex" : "single";
  const sent = Array.isArray(body.screens) ? (body.screens as Record<string, unknown>[]) : [];
  if (!sent.length) throw new Problem("Add at least one screen.");
  if (sent.length > MAX_SCREENS) throw new Problem(`At most ${MAX_SCREENS} screens.`);
  const screens = sent.map((s, i) => {
    const seats = s?.seats === "" || s?.seats == null ? 0 : Number(s.seats);
    if (!Number.isInteger(seats) || seats < 0 || seats > 10000) {
      throw new Problem(`Seats in ${text(s?.name, 60) || `Screen ${i + 1}`} must be a whole number.`);
    }
    return { id: text(s?.id, 40), name: text(s?.name, 60) || `Screen ${i + 1}`, seats };
  });

  await ensureTables();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(724012)");
    let theatreId = id;
    let old: RawScreen[] = [];
    if (theatreId) {
      const { rows } = await client.query<TheatreRow>("SELECT * FROM theatres WHERE id::text = $1", [theatreId]);
      if (!rows[0]) throw new Problem("That theatre doesn't exist.", 404);
      old = rows[0].screens ?? [];
    } else {
      const { rows } = await client.query<{ id: number }>("SELECT COALESCE(MAX(id), 0) + 1 AS id FROM theatres");
      theatreId = String(rows[0].id);
    }
    const before = new Map(old.map((s, i) => [screenOf(theatreId!, s, i).id, s]));
    const used = new Set(before.keys());
    // A show keeps its screen id, so a removed screen's id is never given out again.
    const past = await client.query<{ screen_id: string }>(
      "SELECT DISTINCT screen_id FROM exhibitor_shows WHERE theatre_id = $1",
      [theatreId]
    );
    past.rows.forEach((r) => used.add(r.screen_id));
    const taken = new Set<string>();
    const stored = screens.map((s) => {
      let screenId = before.has(s.id) && !taken.has(s.id) ? s.id : "";
      for (let n = 1; !screenId; n++) if (!used.has(`${theatreId}-s${n}`)) screenId = `${theatreId}-s${n}`;
      used.add(screenId);
      taken.add(screenId);
      return { format: null, hfc: null, slabs: [], ...before.get(screenId), id: screenId, name: s.name, hfa: s.seats };
    });
    const values = [theatreId, name, centre, district, type, stored.length, screens.reduce((n, s) => n + s.seats, 0), JSON.stringify(stored)];
    const { rows } = await client.query<TheatreRow>(
      id
        ? `UPDATE theatres SET theatre=$2, centre=$3, district=$4, type=$5, screen_count=$6, capacity=$7, screens=$8
            WHERE id::text = $1 RETURNING ${COLUMNS}`
        : `INSERT INTO theatres (id, theatre, centre, district, type, screen_count, capacity, screens, hfc_total)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0) RETURNING ${COLUMNS}`,
      values
    );
    await client.query("COMMIT");
    return theatreOf(rows[0]);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ---- A theatre's usual prices and timings ----

// ---- Adding theatres from the distributors' centres list ----

/** Biggest file the website takes. The centres list is about 1.5 MB. */
export const MOST_IMPORT_BYTES = 15 * 1024 * 1024;

export type ImportCheck = ImportResult & {
  sheet: string;
  sheets: string[];
  /** Theatres in the file, each once. */
  found: number;
  duplicates: string[];
  warnings: string[];
  saved: boolean;
};

/** Reads a centres list and adds the theatres that aren't there yet. With save false, nothing is kept. */
export async function importCentresList(
  file: ArrayBuffer,
  opts: { sheet?: string; firstDistrict?: string; save: boolean },
  by: string
): Promise<ImportCheck> {
  if (file.byteLength > MOST_IMPORT_BYTES) throw new Problem("That file is too big for a centres list.");
  let read;
  try {
    read = readCentresList(new Uint8Array(file), { sheet: opts.sheet || undefined, firstDistrict: text(opts.firstDistrict, 80) || "Hyderabad" });
  } catch (e) {
    throw new Problem(e instanceof Error && /sheet/i.test(e.message) ? e.message : "That file couldn't be read. Choose the centres list as .xls or .xlsx.");
  }
  await ensureTables();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await saveImported(client, read.theatres, { prices: STARTER_LIST, timings: DEFAULT_TIMINGS, by });
    await client.query(opts.save ? "COMMIT" : "ROLLBACK");
    return {
      ...result,
      sheet: read.sheet,
      sheets: read.sheets,
      found: read.theatres.length,
      duplicates: read.duplicates,
      warnings: warningsOf(read.theatres),
      saved: opts.save,
    };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export type Setup = { prices: PriceList; timings: Timing[]; savedAt: number | null };

export async function getSetup(theatreId: string): Promise<Setup> {
  const [r] = await query<{ prices: PriceList; timings: Timing[]; updated_at: string }>(
    "SELECT prices, timings, updated_at FROM exhibitor_theatres WHERE theatre_id = $1",
    [theatreId]
  );
  if (!r) return { prices: STARTER_LIST, timings: DEFAULT_TIMINGS, savedAt: null };
  return { prices: { ...EMPTY_LIST, ...r.prices }, timings: r.timings, savedAt: Number(r.updated_at) };
}

function readTimings(input: unknown): Timing[] {
  if (!Array.isArray(input) || !input.length) throw new Problem("Add at least one show time.");
  if (input.length > MAX_TIMINGS) throw new Problem(`At most ${MAX_TIMINGS} shows a day.`);
  const out: Timing[] = [];
  const keys = new Set<string>();
  for (const raw of input) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const label = text(r.label, 40);
    if (!label) throw new Problem("Every show needs a name.");
    if (!isClock(r.time)) throw new Problem(`Set the start time of ${label}.`);
    if (out.some((t) => t.label.toLowerCase() === label.toLowerCase())) throw new Problem(`"${label}" is listed twice.`);
    // A renamed show keeps its key, so shows already entered stay on it.
    let key = text(r.key, 60);
    if (!key || keys.has(key)) {
      const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "show";
      key = base;
      const asked = new Set([...keys, ...input.map((x) => String((x as Timing)?.key ?? ""))]);
      for (let n = 2; asked.has(key); n++) key = `${base}-${n}`;
    }
    keys.add(key);
    out.push({ key, label, time: r.time });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

export async function saveSetup(theatreId: string, body: Record<string, unknown>, by: string): Promise<Setup> {
  await getTheatre(theatreId);
  const before = await getSetup(theatreId);
  const now = Date.now();
  const prices = readPriceList(body, before.prices, now);
  if (!prices.ok) throw new Problem(prices.error);
  const timings = readTimings(body.timings ?? before.timings);
  await query(
    `INSERT INTO exhibitor_theatres (theatre_id, prices, timings, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (theatre_id) DO UPDATE SET prices = EXCLUDED.prices, timings = EXCLUDED.timings,
       updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by`,
    [theatreId, JSON.stringify(prices.value), JSON.stringify(timings), now, by]
  );
  return { prices: prices.value, timings, savedAt: now };
}

// ---- A movie's own prices ----

/** theatreId '' is the movie's price list for every theatre. */
export async function getMoviePrices(movieId: string, theatreId: string): Promise<{ prices: PriceList; savedAt: number | null }> {
  const [r] = await query<{ prices: PriceList; updated_at: string }>(
    "SELECT prices, updated_at FROM exhibitor_movie_prices WHERE movie_id = $1 AND theatre_id = $2",
    [movieId, theatreId]
  );
  return r ? { prices: { ...EMPTY_LIST, ...r.prices }, savedAt: Number(r.updated_at) } : { prices: EMPTY_LIST, savedAt: null };
}

/**
 * What a show of this movie starts at where the movie has no price of its own:
 * the rows the price form offers, so the office doesn't have to retype names.
 */
export async function usualPrices(movieId: string, theatreId: string): Promise<PriceList> {
  if (theatreId) {
    const [setup, everywhere] = await Promise.all([getSetup(theatreId), getMoviePrices(movieId, "")]);
    const items = (key: "tickets" | "canteen" | "other") => {
      const movie = new Map(everywhere.prices[key].map((i) => [i.item.toLowerCase(), i]));
      const usual = setup.prices[key].map((i) => movie.get(i.item.toLowerCase()) ?? i);
      return [...usual, ...everywhere.prices[key].filter((i) => !usual.includes(i))];
    };
    const movie = new Map(everywhere.prices.parking.map((p) => [p.type.toLowerCase(), p]));
    const usual = setup.prices.parking.map((p) => movie.get(p.type.toLowerCase()) ?? p);
    return {
      tickets: items("tickets"),
      canteen: items("canteen"),
      parking: [...usual, ...everywhere.prices.parking.filter((p) => !usual.includes(p))],
      other: items("other"),
    };
  }
  // For every theatre there's no one usual price, only the names in use.
  const saved = await query<{ prices: PriceList }>("SELECT prices FROM exhibitor_theatres");
  const lists = saved.length ? saved.map((r) => ({ ...EMPTY_LIST, ...r.prices })) : [STARTER_LIST];
  const names = (all: string[]) => [...new Map(all.map((n) => [n.toLowerCase(), n])).values()].slice(0, MAX_LINES);
  return {
    tickets: names(lists.flatMap((l) => l.tickets.map((i) => i.item))).map((item) => ({ item, price: null })),
    canteen: names(lists.flatMap((l) => l.canteen.map((i) => i.item))).map((item) => ({ item, price: null })),
    parking: names(lists.flatMap((l) => l.parking.map((p) => p.type))).map((type) => ({ type, rate: null, slots: null })),
    other: names(lists.flatMap((l) => l.other.map((i) => i.item))).map((item) => ({ item, price: null })),
  };
}

export async function saveMoviePrices(movieId: string, theatreId: string, body: Record<string, unknown>, by: string) {
  if (theatreId) await getTheatre(theatreId);
  const before = await getMoviePrices(movieId, theatreId);
  const now = Date.now();
  const prices = readPriceList(body, before.prices, now);
  if (!prices.ok) throw new Problem(prices.error);
  await query(
    `INSERT INTO exhibitor_movie_prices (movie_id, theatre_id, prices, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (movie_id, theatre_id) DO UPDATE SET prices = EXCLUDED.prices,
       updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by`,
    [movieId, theatreId, JSON.stringify(prices.value), now, by]
  );
  return { prices: prices.value, savedAt: now };
}
