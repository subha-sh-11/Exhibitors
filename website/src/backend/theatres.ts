import { FILL_SHOW_SEATS } from "@/backend/core/company-seats";
import { ensureTables, query } from "@/backend/core/db";
import { isClock, readMoney } from "@/backend/core/input";
import { pool } from "@/backend/core/pool";
import { Problem } from "@/backend/core/problem";
import { readCentresList, saveImported, warningsOf, type ImportResult } from "@/backend/theatre-import";
import { USUAL_MC } from "@/shared/gst";
import { EMPTY_LIST, MAX_LINES, readParkingRates, readPriceList, STARTER_LIST, startingTickets, USUAL_PARKING, type ParkingRates, type PriceList } from "@/shared/lines";
import { isRegion, type Region } from "@/shared/regions";
import { DEFAULT_TIMINGS, type Timing } from "@/shared/timings";

// Theatres, their screens and timings, and ticket prices.

export type Screen = { id: string; name: string; seats: number };
export type TheatreInfo = {
  id: string;
  name: string;
  centre: string;
  district: string;
  type: "multiplex" | "single";
  region: Region;
  /** The maintenance charge in each ticket's price. */
  mc: number;
  /** The theatre's rent for a week, or 0. */
  rentWeek: number;
  screens: Screen[];
  /** Deleted: nothing new is entered or booked there, but its past shows still count. */
  removed: boolean;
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
  region: Region;
  mc: string;
  rent_week: string;
  screens: RawScreen[] | null;
  removed: boolean;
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
  region: r.region,
  mc: Number(r.mc),
  rentWeek: Number(r.rent_week),
  screens: (r.screens ?? []).map((s, i) => screenOf(r.id, s, i)),
  removed: r.removed,
});

const COLUMNS = "id, theatre, centre, district, type, region, mc, rent_week, screens, removed_at IS NOT NULL AS removed";

/** Every theatre, without the deleted ones unless a report on past days asks for them. */
export async function listTheatres({ withDeleted = false } = {}): Promise<TheatreInfo[]> {
  const rows = await query<TheatreRow>(
    `SELECT ${COLUMNS} FROM theatres ${withDeleted ? "" : "WHERE removed_at IS NULL"} ORDER BY district, centre, theatre, id`
  );
  return rows.map(theatreOf);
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
    `SELECT t.id, t.sno, t.theatre, t.centre, t.district, t.type, t.region, t.mc, t.rent_week, t.screens, t.hfc_total, FALSE AS removed,
            e.prices -> 'tickets' AS tickets, e.theatre_id IS NOT NULL AS saved
       FROM theatres t LEFT JOIN exhibitor_theatres e ON e.theatre_id = t.id::text
      WHERE t.removed_at IS NULL ORDER BY t.sno NULLS LAST, t.theatre, t.id`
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

/** One theatre, even a deleted one, whose past days can still be opened. */
export async function getTheatre(id: string): Promise<TheatreInfo> {
  const [row] = await query<TheatreRow>(`SELECT ${COLUMNS} FROM theatres WHERE id::text = $1`, [id]);
  if (!row) throw new Problem("That theatre doesn't exist.", 404);
  return theatreOf(row);
}

/** One theatre to enter or change something at, so not a deleted one. */
export async function openTheatre(id: string): Promise<TheatreInfo> {
  const theatre = await getTheatre(id);
  if (theatre.removed) throw new Problem("This theatre has been deleted. An admin can bring it back on the Theatres page.", 409);
  return theatre;
}

/** What's deleted, newest first, as the Theatres page lists it. */
export async function deletedTheatres() {
  const rows = await query<{ id: string; name: string | null; centre: string | null; region: string; at: Date }>(
    "SELECT id::text AS id, theatre AS name, centre, region, removed_at AS at FROM theatres WHERE removed_at IS NOT NULL ORDER BY removed_at DESC"
  );
  return rows.map((r) => ({ id: r.id, name: r.name ?? "", detail: [...new Set([r.centre, r.region].filter(Boolean))].join(", "), at: r.at.toISOString() }));
}

/** Takes a theatre out of every list, or brings it back. Its shows, prices and managers are kept. */
export async function setTheatreDeleted(id: string, deleted: boolean) {
  await getTheatre(id);
  await query(`UPDATE theatres SET removed_at = ${deleted ? "COALESCE(removed_at, now())" : "NULL"} WHERE id::text = $1`, [id]);
}

/** Adds a theatre, or changes one. A screen keeps its id, so its past shows stay with it. */
export async function saveTheatre(id: string | null, body: Record<string, unknown>): Promise<TheatreInfo> {
  const name = text(body.name, 120);
  if (!name) throw new Problem("Enter the theatre's name.");
  const centre = text(body.centre, 80);
  if (!centre) throw new Problem("Enter the theatre's place.");
  const district = text(body.district, 80);
  const region = body.region;
  if (!isRegion(region)) throw new Problem("Choose the theatre's region.");
  const mc = body.mc === undefined ? USUAL_MC : readMoney(body.mc, "The maintenance charge");
  if (mc > 100) throw new Problem("The maintenance charge is for one ticket, so it can't be over ₹100.");
  const rentWeek = readMoney(body.rentWeek, "The theatre's rent");
  const sent = Array.isArray(body.screens) ? (body.screens as Record<string, unknown>[]) : [];
  if (!sent.length) throw new Problem("Add at least one screen.");
  if (sent.length > MAX_SCREENS) throw new Problem(`At most ${MAX_SCREENS} screens.`);
  // As the admin chose: some single screen theatres have two or three halls. Unsaid, more than one screen is a multiplex.
  const type = body.type === "multiplex" || body.type === "single" ? body.type : sent.length > 1 ? "multiplex" : "single";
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
      const { rows } = await client.query<TheatreRow & { removed_at: Date | null }>("SELECT * FROM theatres WHERE id::text = $1", [theatreId]);
      if (!rows[0]) throw new Problem("That theatre doesn't exist.", 404);
      if (rows[0].removed_at) throw new Problem("This theatre has been deleted. Bring it back first.", 409);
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
    const values = [theatreId, name, centre, district, type, stored.length, screens.reduce((n, s) => n + s.seats, 0), JSON.stringify(stored), region, mc, rentWeek];
    const { rows } = await client.query<TheatreRow>(
      id
        ? `UPDATE theatres SET theatre=$2, centre=$3, district=$4, type=$5, screen_count=$6, capacity=$7, screens=$8, region=$9, mc=$10, rent_week=$11
            WHERE id::text = $1 RETURNING ${COLUMNS}`
        : `INSERT INTO theatres (id, theatre, centre, district, type, screen_count, capacity, screens, region, mc, rent_week, hfc_total)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0) RETURNING ${COLUMNS}`,
      values
    );
    // Seats typed for the first time also count for the shows already entered there.
    if (id) await client.query(FILL_SHOW_SEATS, [theatreId]);
    await client.query("COMMIT");
    return theatreOf(rows[0]);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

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
  opts: { sheet?: string; firstDistrict?: string; region: unknown; save: boolean },
  by: string
): Promise<ImportCheck> {
  const { region } = opts;
  if (!isRegion(region)) throw new Problem("Choose the region these theatres are in.");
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
    const result = await saveImported(client, read.theatres, { region, timings: DEFAULT_TIMINGS, by });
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

// ---- A theatre's usual ticket prices and timings ----

export type Setup = { prices: PriceList; parking: ParkingRates; timings: Timing[]; savedAt: number | null };

// Lists saved when canteen and parking had prices too still hold them. Only the tickets are read; parking has its own column.
const listOf = (saved: Partial<PriceList> | null): PriceList => ({ tickets: saved?.tickets ?? [] });

/** Each theatre's prices and timings, by its id. One never set up starts from the starter list. */
export async function getSetups(theatreIds: string[]): Promise<Map<string, Setup>> {
  const rows = await query<{ id: string; prices: PriceList; parking: ParkingRates | null; timings: Timing[]; updated_at: string }>(
    "SELECT theatre_id AS id, prices, parking, timings, updated_at FROM exhibitor_theatres WHERE theatre_id = ANY($1)",
    [theatreIds]
  );
  const saved = new Map(rows.map((r) => [r.id, { prices: listOf(r.prices), parking: { ...USUAL_PARKING, ...r.parking }, timings: r.timings, savedAt: Number(r.updated_at) }]));
  return new Map(theatreIds.map((id) => [id, saved.get(id) ?? { prices: STARTER_LIST, parking: USUAL_PARKING, timings: DEFAULT_TIMINGS, savedAt: null }]));
}
export const getSetup = async (theatreId: string): Promise<Setup> => (await getSetups([theatreId])).get(theatreId)!;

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
  await openTheatre(theatreId);
  const before = await getSetup(theatreId);
  const now = Date.now();
  const prices = readPriceList(body);
  if (!prices.ok) throw new Problem(prices.error);
  const parking = body.parking === undefined ? { ok: true as const, value: before.parking } : readParkingRates(body.parking);
  if (!parking.ok) throw new Problem(parking.error);
  const timings = readTimings(body.timings ?? before.timings);
  await query(
    `INSERT INTO exhibitor_theatres (theatre_id, prices, timings, updated_at, updated_by, parking) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (theatre_id) DO UPDATE SET prices = EXCLUDED.prices, parking = EXCLUDED.parking, timings = EXCLUDED.timings,
       updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by`,
    [theatreId, JSON.stringify(prices.value), JSON.stringify(timings), now, by, JSON.stringify(parking.value)]
  );
  return { prices: prices.value, parking: parking.value, timings, savedAt: now };
}

// ---- A movie's own ticket prices ----

/** theatreId '' is the movie's price list for every theatre. */
export async function getMoviePrices(movieId: string, theatreId: string): Promise<{ prices: PriceList; savedAt: number | null }> {
  const [r] = await query<{ prices: PriceList; updated_at: string }>(
    "SELECT prices, updated_at FROM exhibitor_movie_prices WHERE movie_id = $1 AND theatre_id = $2",
    [movieId, theatreId]
  );
  return r ? { prices: listOf(r.prices), savedAt: Number(r.updated_at) } : { prices: EMPTY_LIST, savedAt: null };
}

/**
 * What a show of this movie starts at where the movie has no price of its own:
 * the rows the price form offers, so nobody has to retype names.
 */
export async function usualPrices(movieId: string, theatreId: string): Promise<PriceList> {
  if (theatreId) {
    const [setup, everywhere] = await Promise.all([getSetup(theatreId), getMoviePrices(movieId, "")]);
    const tickets = startingTickets({ theatre: setup.prices, movieHere: EMPTY_LIST, movieEverywhere: everywhere.prices });
    return { tickets: tickets.map(({ item, price }) => ({ item, price })) };
  }
  // For every theatre there's no one usual price, only the names in use.
  const saved = await query<{ prices: PriceList }>("SELECT prices FROM exhibitor_theatres");
  const lists = saved.length ? saved.map((r) => listOf(r.prices)) : [STARTER_LIST];
  const names = (all: string[]) => [...new Map(all.map((n) => [n.toLowerCase(), n])).values()].slice(0, MAX_LINES);
  return { tickets: names(lists.flatMap((l) => l.tickets.map((i) => i.item))).map((item) => ({ item, price: null })) };
}

export async function saveMoviePrices(movieId: string, theatreId: string, body: Record<string, unknown>, by: string) {
  if (theatreId) await openTheatre(theatreId);
  const now = Date.now();
  const prices = readPriceList(body);
  if (!prices.ok) throw new Problem(prices.error);
  await query(
    `INSERT INTO exhibitor_movie_prices (movie_id, theatre_id, prices, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (movie_id, theatre_id) DO UPDATE SET prices = EXCLUDED.prices,
       updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by`,
    [movieId, theatreId, JSON.stringify(prices.value), now, by]
  );
  return { prices: prices.value, savedAt: now };
}
