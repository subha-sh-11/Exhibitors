import * as XLSX from "xlsx";

// Reads the distributors' centres list ("Nizam Centers Ticket Price List" and the like): one row per
// screen, with rate and seat pairs. The rules are the ones Cine Distribution uses for the same file,
// so both products read it alike. It imports nothing from the app, so a script can run it as it is.

export type ImportedScreen = {
  name: string;
  seats: number;
  /** Highest rate first, each with its class name. */
  classes: { name: string; rate: number; seats: number }[];
};

export type ImportedTheatre = {
  /** The row it starts on, counted from 1 as Excel does. */
  row: number;
  no: number | null;
  name: string;
  centre: string;
  district: string;
  type: "multiplex" | "single";
  format: string;
  screens: ImportedScreen[];
  /** Usual ticket prices by class name, highest first. */
  prices: { name: string; rate: number }[];
  warnings: string[];
};

export type ImportedFile = { sheet: string; sheets: string[]; theatres: ImportedTheatre[]; duplicates: string[] };

type Cell = string | number | boolean | Date | null;

const text = (v: Cell | undefined) => String(v ?? "").replace(/\s+/g, " ").trim();
function number(v: Cell | undefined): number | null {
  const cleaned = text(v).replace(/[,₹]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
const titleCase = (v: string) => v.toLowerCase().replace(/(^|[\s.-])\p{L}/gu, (c) => c.toUpperCase());

type Columns = { sno: number; centre: number; name: number; format: number; hfa: number; pairs: [number, number][] };

function columnsOf(row: Cell[]): Columns | null {
  const labels = row.map((c) => text(c).toLowerCase());
  const find = (p: RegExp) => labels.findIndex((l) => p.test(l));
  const sno = find(/^s\.?\s*no\.?$/);
  const name = find(/^theatre/);
  if (sno < 0 || name < 0) return null;
  const pairs: [number, number][] = [];
  labels.forEach((l, i) => {
    if (l === "rate" && /^(aud|seats?)/.test(labels[i + 1] ?? "")) pairs.push([i, i + 1]);
  });
  if (!pairs.length) return null;
  // The format (2K, UFO, QUBE…) has no heading: it's the column right after the theatre's name.
  return { sno, centre: find(/^cent(re|er)/), name, format: name + 1, hfa: find(/^h\.?f\.?a/), pairs };
}

// The list has rates but no class names, so a theatre's rates are named highest first, with the
// names the office uses at multiplexes and at single screens.
const MULTIPLEX_NAMES = [
  ["Classic"],
  ["Recliner", "Classic"],
  ["Recliner", "Premium", "Classic"],
  ["Recliner", "Premium", "Classic", "Economy"],
  ["Recliner", "Premium", "Classic", "Economy", "Budget"],
];
const SINGLE_NAMES = [["Balcony"], ["Balcony", "Second class"], ["Balcony", "First class", "Second class"], ["Balcony", "First class", "Second class", "Third class"]];
function className(multiplex: boolean, tiers: number, tier: number) {
  const names = multiplex ? MULTIPLEX_NAMES : SINGLE_NAMES;
  return (tiers <= names.length ? names[tiers - 1] : names[names.length - 1])[tier] ?? `Class ${tier + 1}`;
}

function distance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = row;
  }
  return previous[b.length];
}

/** Reads the newest sheet, unless one is named. The files gain a sheet for each film, so the last is the newest. */
export function readCentresList(file: ArrayBuffer | Uint8Array, opts: { sheet?: string; firstDistrict?: string } = {}): ImportedFile {
  const book = XLSX.read(file, { type: "array", cellFormula: false, cellHTML: false, sheetRows: 50_000 });
  const sheets = book.SheetNames;
  if (opts.sheet && !sheets.includes(opts.sheet)) throw new Error(`There is no sheet called ${opts.sheet}.`);
  for (const sheet of opts.sheet ? [opts.sheet] : [...sheets].reverse()) {
    const ws = book.Sheets[sheet];
    const rows = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, blankrows: true, defval: "" });
    if (!rows.slice(0, 10).some(columnsOf)) continue;
    const firstRow = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
    return { sheet, sheets, ...readRows(rows, firstRow, opts.firstDistrict ?? "City") };
  }
  throw new Error("No sheet has the centres list's columns (S.NO, THEATRE NAME, RATE, AUD).");
}

function readRows(rows: Cell[][], firstRow: number, firstDistrict: string) {
  type Draft = { t: ImportedTheatre; list: number; rates: Map<string, Map<number, number>> };
  const drafts: Draft[] = [];
  let columns: Columns | null = null;
  let district = firstDistrict;
  let list = 0;
  let current: Draft | null = null;

  for (const [index, row] of rows.entries()) {
    const header = columnsOf(row);
    if (header) {
      // Each heading starts another list, back in the first district: multiplexes, then single screens.
      columns = header;
      district = firstDistrict;
      list += 1;
      current = null;
      continue;
    }
    if (!columns) continue;
    const at = firstRow + index;
    const centre = columns.centre >= 0 ? text(row[columns.centre]) : "";
    const name = text(row[columns.name]);
    const dist = /^dist(rict)?\s*[:-]\s*(.+)$/i.exec(centre);
    if (dist) {
      district = titleCase(dist[2]);
      continue;
    }
    if (!name) continue;

    // A serial number starts a theatre. A row without one is another of its screens.
    const starts = number(row[columns.sno]) !== null || !current;
    if (starts) {
      current = {
        t: {
          row: at,
          no: number(row[columns.sno]),
          name: name.replace(/\s*\bSC(REEN)?\s*-?\s*1$/i, "") || name,
          centre,
          district,
          type: "single",
          format: text(row[columns.format]),
          screens: [],
          prices: [],
          warnings: [],
        },
        list,
        rates: new Map(),
      };
      drafts.push(current);
    }
    const d = current!;
    const numbered = /^(?:SCREEN|SC)\s*-?\s*(\d+)(.*)$/i.exec(name);
    let screen = starts ? "Screen 1" : numbered ? `Screen ${numbered[1]}${numbered[2]}` : name;
    if (!starts && centre && centre.toLowerCase() !== d.t.centre.toLowerCase()) screen += ` (${centre})`;
    // Two rows with one screen number are two screens.
    if (d.rates.has(screen)) {
      let copy = 2;
      while (d.rates.has(`${screen} (${copy})`)) copy += 1;
      screen = `${screen} (${copy})`;
    }
    const rates = new Map<number, number>();
    for (const [r, s] of columns.pairs) {
      const rate = number(row[r]) ?? 0;
      const seats = number(row[s]) ?? 0;
      if (rate > 0 && seats > 0) rates.set(rate, (rates.get(rate) ?? 0) + seats);
      else if (seats > 0) d.t.warnings.push(`Row ${at}: ${seats} seats have no rate, so they were left out.`);
    }
    // Such as MORNING SHOWS: a price for some shows, not a screen.
    if (/\bshows?\b/i.test(name)) {
      d.t.warnings.push(`Row ${at}: "${name}" looks like a show's price, not a screen, so it was left out.`);
      continue;
    }
    if (!rates.size) {
      d.t.warnings.push(`Row ${at}: ${screen} has no seats, so it was left out.`);
      continue;
    }
    d.rates.set(screen, rates);
  }

  // One district spelt two ways, such as Mahaboobnagar and Mahabubnagar, becomes the commoner spelling.
  const counts = new Map<string, number>();
  for (const { t } of drafts) counts.set(t.district, (counts.get(t.district) ?? 0) + 1);
  const spelling = new Map<string, string>();
  for (const a of counts.keys()) {
    const same = [...counts.keys()].filter((b) => Math.min(a.length, b.length) >= 8 && distance(a.toLowerCase(), b.toLowerCase()) <= 2);
    spelling.set(a, same.sort((x, y) => counts.get(y)! - counts.get(x)! || x.localeCompare(y))[0]);
  }

  const seen = new Set<string>();
  const duplicates: string[] = [];
  const theatres: ImportedTheatre[] = [];
  for (const { t, list: from, rates } of drafts) {
    t.district = spelling.get(t.district) ?? t.district;
    // The file's first list is multiplexes, even one with a single screen so far, as the office
    // counts them. A file with one list says it by the screens.
    t.type = (list > 1 ? from === 1 : rates.size > 1) ? "multiplex" : "single";
    const multiplex = t.type === "multiplex";
    const tiers = [...new Set([...rates.values()].flatMap((r) => [...r.keys()]))].sort((a, b2) => b2 - a);
    t.prices = tiers.map((rate, tier) => ({ name: className(multiplex, tiers.length, tier), rate }));
    t.screens = [...rates].map(([name, r]) => {
      const classes = [...r].sort(([a], [b2]) => b2 - a).map(([rate, seats]) => ({ name: className(multiplex, tiers.length, tiers.indexOf(rate)), rate, seats }));
      return { name, seats: classes.reduce((n, c) => n + c.seats, 0), classes };
    });
    if (!t.screens.length) continue;
    // Some theatres are in both lists. The first one is kept.
    const key = `${t.name}|${t.centre}`.toLowerCase();
    if (seen.has(key)) {
      duplicates.push(`${t.name}, ${t.centre} (row ${t.row})`);
      continue;
    }
    seen.add(key);
    theatres.push(t);
  }
  return { theatres, duplicates };
}

/** Anything that runs SQL: a pg client, or a pool's client inside a transaction. */
type Db = { query: <R>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> };

export type ImportResult = {
  added: { name: string; centre: string; type: ImportedTheatre["type"] }[];
  /** Already there by name and centre, so left as they are. */
  already: number;
};

/**
 * Adds the theatres that aren't there yet, with their screens, seats, rates and usual ticket prices.
 * Call it inside a transaction: it locks the theatres table's numbering until the transaction ends.
 */
export async function saveImported(
  db: Db,
  theatres: ImportedTheatre[],
  start: { region: string; timings: unknown[]; by: string }
): Promise<ImportResult> {
  const keyOf = (name: string, centre: string) => `${name}|${centre}`.trim().toLowerCase();
  await db.query("SELECT pg_advisory_xact_lock(724012)");
  const { rows: have } = await db.query<{ theatre: string | null; centre: string | null }>("SELECT theatre, centre FROM theatres WHERE removed_at IS NULL");
  const known = new Set(have.map((r) => keyOf(r.theatre ?? "", r.centre ?? "")));
  const { rows: top } = await db.query<{ id: string | number }>("SELECT COALESCE(MAX(id), 0) AS id FROM theatres");
  let next = Number(top[0].id);
  const result: ImportResult = { added: [], already: 0 };

  for (const t of theatres) {
    if (known.has(keyOf(t.name, t.centre))) {
      result.already += 1;
      continue;
    }
    const id = (next += 1);
    const screens = t.screens.map((s, i) => ({
      id: `${id}-s${i + 1}`,
      name: s.name,
      format: i === 0 ? t.format || null : null,
      hfa: s.seats,
      hfc: s.classes.reduce((n, c) => n + c.rate * c.seats, 0),
      slabs: s.classes.map((c) => ({ name: c.name, rate: c.rate, aud: c.seats })),
    }));
    await db.query(
      `INSERT INTO theatres (id, sno, district, centre, theatre, format, type, screen_count, capacity, hfc_total, screens, region)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        t.no,
        t.district,
        t.centre,
        t.name,
        t.format || null,
        t.type,
        screens.length,
        screens.reduce((n, s) => n + s.hfa, 0),
        Math.round(screens.reduce((n, s) => n + s.hfc, 0)),
        JSON.stringify(screens),
        start.region,
      ]
    );
    const prices = { tickets: t.prices.map((p) => ({ item: p.name, price: p.rate })) };
    await db.query(
      `INSERT INTO exhibitor_theatres (theatre_id, prices, timings, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (theatre_id) DO NOTHING`,
      [String(id), JSON.stringify(prices), JSON.stringify(start.timings), Date.now(), start.by]
    );
    known.add(keyOf(t.name, t.centre));
    result.added.push({ name: t.name, centre: t.centre, type: t.type });
  }
  return result;
}

/** What a file's rows say to check: theatres left out or changed while reading. */
export const warningsOf = (theatres: ImportedTheatre[]) => theatres.flatMap((t) => t.warnings.map((w) => `${t.name}, ${t.centre}: ${w}`));
