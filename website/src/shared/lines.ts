// What an exhibitor collects on a show: tickets, canteen, parking and other income.
//
// Pure rules shared by the server and the office pages. No server-only imports.
//
// Prices change from show to show, so every show keeps the price actually
// charged on each line. The office's price lists only decide what a new show
// starts at; see startingLines.

import { round2 } from "./money.ts";

export type ItemLine = { item: string; price: number | null; qty: number | null };
export type ParkingLine = {
  type: string;
  rate: number | null;
  vehicles: number | null;
  slots: number | null; // the theatre's spaces for this vehicle type
};
/** For tickets, item is the seat class and price includes GST. */
export type ShowLines = { tickets: ItemLine[]; canteen: ItemLine[]; parking: ParkingLine[]; other: ItemLine[] };
/** income is everything collected, with the tickets' GST still in it. */
export type ShowTotals = {
  ticketTotal: number;
  ticketGst: number;
  canteenTotal: number;
  parkingTotal: number;
  otherTotal: number;
  income: number;
};

// `at` is when the office last changed that one price (ms), so adding an item
// to a list doesn't make every other price on it count as new.
export type ItemDefault = { item: string; price: number | null; at?: number };
export type ParkingDefault = { type: string; rate: number | null; slots: number | null; at?: number };
export type PriceList = { tickets: ItemDefault[]; canteen: ItemDefault[]; parking: ParkingDefault[]; other: ItemDefault[] };

export const STARTER_LIST: PriceList = {
  tickets: ["Balcony", "First class"].map((item) => ({ item, price: null })),
  canteen: ["Popcorn", "Soft drink", "Snacks", "Water bottle", "Combo"].map((item) => ({ item, price: null })),
  parking: ["Two-wheeler", "Four-wheeler"].map((type) => ({ type, rate: null, slots: null })),
  other: [], // the office names these
};
export const EMPTY_LIST: PriceList = { tickets: [], canteen: [], parking: [], other: [] };

export const MAX_LINES = 40;
export const MAX_NAME = 60;
export const MAX_PRICE = 100000; // ₹ for one item or vehicle
export const MAX_COUNT = 100000; // items or vehicles in one show

const keyOf = (name: string) => name.toLowerCase();

export const lineAmount = (price: number | null | undefined, count: number | null | undefined) =>
  round2((Number(price) || 0) * (Number(count) || 0));

export const itemsTotal = (lines: ItemLine[]) => round2(lines.reduce((s, l) => s + lineAmount(l.price, l.qty), 0));
export const parkingTotal = (lines: ParkingLine[]) =>
  round2(lines.reduce((s, l) => s + lineAmount(l.rate, l.vehicles), 0));

/**
 * GST on a cinema ticket, in percent, since 22 September 2025: 5 up to ₹100 before GST, 18 above it.
 * Prices here include GST, so the last 5% ticket is ₹105.
 */
export const ticketGstRate = (price: number) => (price <= 105 ? 5 : 18);
/** The GST inside the tickets' prices. */
export const ticketsGst = (lines: ItemLine[]) =>
  round2(
    lines.reduce((s, l) => {
      const rate = ticketGstRate(Number(l.price) || 0);
      return s + round2((lineAmount(l.price, l.qty) * rate) / (100 + rate));
    }, 0)
  );
export const ticketsSold = (lines: ItemLine[]) => lines.reduce((s, l) => s + (Number(l.qty) || 0), 0);

export function showTotals(lines: ShowLines): ShowTotals {
  const ticketTotal = itemsTotal(lines.tickets);
  const canteenTotal = itemsTotal(lines.canteen);
  const parking = parkingTotal(lines.parking);
  const otherTotal = itemsTotal(lines.other);
  return {
    ticketTotal,
    ticketGst: ticketsGst(lines.tickets),
    canteenTotal,
    parkingTotal: parking,
    otherTotal,
    income: round2(ticketTotal + canteenTotal + parking + otherTotal),
  };
}

export const vehiclesParked = (lines: ParkingLine[]) => lines.reduce((s, l) => s + (Number(l.vehicles) || 0), 0);

/** Parking lines with more vehicles than the theatre has spaces for. Flagged, never blocked. */
export const parkingOverSlots = (lines: ParkingLine[]) =>
  lines.filter((l) => l.slots != null && l.slots > 0 && (Number(l.vehicles) || 0) > l.slots);

// ---- Checking what was sent ----

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const cleanName = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);

// Blank is null; anything that isn't a plain number is NaN, which the checks refuse.
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "number" && typeof v !== "string") return NaN;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function priceError(v: number | null, what: string): string | null {
  if (v === null) return null;
  if (Number.isNaN(v) || v < 0) return `${what} must be 0 or more.`;
  if (v > MAX_PRICE) return `${what} looks too high (over ₹${MAX_PRICE.toLocaleString("en-IN")}).`;
  return null;
}
function countError(v: number | null, what: string): string | null {
  if (v === null) return null;
  if (!Number.isInteger(v) || v < 0) return `${what} must be a whole number, 0 or more.`;
  if (v > MAX_COUNT) return `${what} looks too high.`;
  return null;
}

function rowsOf(input: unknown, what: string): Result<Record<string, unknown>[]> {
  if (input === undefined || input === null) return { ok: true, value: [] };
  if (!Array.isArray(input)) return fail(`The ${what} entry can't be read.`);
  if (input.length > MAX_LINES) return fail(`At most ${MAX_LINES} ${what} lines.`);
  return { ok: true, value: input.map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>) : {})) };
}

/** Ticket, canteen or other income lines of one show. Untouched lines are dropped. */
export function readItems(input: unknown, what: "ticket" | "canteen" | "other income"): Result<ItemLine[]> {
  const rows = rowsOf(input, what);
  if (!rows.ok) return rows;
  const out: ItemLine[] = [];
  const seen = new Set<string>();
  for (const r of rows.value) {
    const item = cleanName(r.item);
    const price = num(r.price);
    const qty = num(r.qty);
    if (price === null && !qty && !Number.isNaN(qty)) continue;
    if (!item) return fail(`Every ${what} line needs a name.`);
    if (seen.has(keyOf(item))) return fail(`"${item}" is listed twice under ${what === "ticket" ? "tickets" : what}.`);
    seen.add(keyOf(item));
    const bad = priceError(price, `The price of ${item}`) ?? countError(qty, `${item} sold`);
    if (bad) return fail(bad);
    if (qty && price === null) return fail(`Enter the price charged for ${item}.`);
    out.push({ item, price: price === null ? null : round2(price), qty: qty ?? 0 });
  }
  return { ok: true, value: out };
}

/** Parking lines of one show. Spaces come from the theatre's setup, not from what was sent. */
export function readParking(input: unknown, setup: ParkingDefault[]): Result<ParkingLine[]> {
  const rows = rowsOf(input, "parking");
  if (!rows.ok) return rows;
  const slots = new Map(setup.map((p) => [keyOf(p.type), p.slots]));
  const out: ParkingLine[] = [];
  const seen = new Set<string>();
  for (const r of rows.value) {
    const type = cleanName(r.type);
    const rate = num(r.rate);
    const vehicles = num(r.vehicles);
    if (rate === null && !vehicles && !Number.isNaN(vehicles)) continue;
    if (!type) return fail("Every parking line needs a vehicle type.");
    if (seen.has(keyOf(type))) return fail(`"${type}" is listed twice under parking.`);
    seen.add(keyOf(type));
    const bad = priceError(rate, `The ${type} parking rate`) ?? countError(vehicles, `${type} vehicles`);
    if (bad) return fail(bad);
    if (vehicles && rate === null) return fail(`Enter the parking rate charged for ${type}.`);
    out.push({
      type,
      rate: rate === null ? null : round2(rate),
      vehicles: vehicles ?? 0,
      slots: slots.get(keyOf(type)) ?? null,
    });
  }
  return { ok: true, value: out };
}

/** One of the office's price lists. A price that didn't change keeps the time it was set. */
export function readPriceList(input: unknown, before: PriceList, now: number): Result<PriceList> {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  const items = (key: "tickets" | "canteen" | "other", what: string): Result<ItemDefault[]> => {
    const rows = rowsOf(body[key], what);
    if (!rows.ok) return rows;
    const old = new Map((before[key] ?? []).map((i) => [keyOf(i.item), i]));
    const out: ItemDefault[] = [];
    for (const r of rows.value) {
      const item = cleanName(r.item);
      const price = num(r.price);
      if (!item && price === null) continue;
      if (!item) return fail(`Every ${what} row needs a name.`);
      if (out.some((o) => keyOf(o.item) === keyOf(item))) return fail(`"${item}" is listed twice under ${what}.`);
      const bad = priceError(price, `The price of ${item}`);
      if (bad) return fail(bad);
      const value = price === null ? null : round2(price);
      const was = old.get(keyOf(item));
      out.push({ item, price: value, at: was && was.price === value ? (was.at ?? now) : now });
    }
    return { ok: true, value: out };
  };

  const tickets = items("tickets", "tickets");
  if (!tickets.ok) return tickets;
  const canteen = items("canteen", "canteen");
  if (!canteen.ok) return canteen;
  const other = items("other", "other income");
  if (!other.ok) return other;

  const rows = rowsOf(body.parking, "parking");
  if (!rows.ok) return rows;
  const old = new Map(before.parking.map((p) => [keyOf(p.type), p]));
  const parking: ParkingDefault[] = [];
  for (const r of rows.value) {
    const type = cleanName(r.type);
    const rate = num(r.rate);
    const slots = num(r.slots);
    if (!type && rate === null && slots === null) continue;
    if (!type) return fail("Every parking row needs a vehicle type.");
    if (parking.some((p) => keyOf(p.type) === keyOf(type))) return fail(`"${type}" is listed twice under parking.`);
    const bad = priceError(rate, `The ${type} rate`) ?? countError(slots, `${type} spaces`);
    if (bad) return fail(bad);
    const value = rate === null ? null : round2(rate);
    const was = old.get(keyOf(type));
    parking.push({ type, rate: value, slots, at: was && was.rate === value ? (was.at ?? now) : now });
  }
  return { ok: true, value: { tickets: tickets.value, canteen: canteen.value, parking, other: other.value } };
}

// ---- What a new show starts at ----

/** A price charged on a past show. `at` is when that show was saved (ms). */
export type Charged = { name: string; price: number; at: number };
export type ChargedPrices = {
  tickets: Record<string, Charged>;
  canteen: Record<string, Charged>;
  parking: Record<string, Charged>;
  other: Record<string, Charged>;
};

type Priced = { price: number; at: number } | null;
const newest = (a: Priced, b: Priced) => (a && b ? (b.at > a.at ? b : a) : (a ?? b));
const priced = (price: number | null | undefined, at: number | undefined): Priced =>
  price === null || price === undefined ? null : { price, at: at ?? 0 };

/**
 * The lines a new show opens with. Counts are always empty. Each price is the
 * office's, or what this movie was last charged at this theatre if that's newer.
 * The office's price is the movie's own for this theatre, else its own for every
 * theatre, else the theatre's usual one. What another movie charged here is only
 * a fallback for something the office has never priced: prices are per movie.
 */
export function startingLines(from: {
  theatre: PriceList;
  /** When the office last saved the theatre's list, or null if it never has. */
  theatreSavedAt: number | null;
  movieHere: PriceList;
  movieEverywhere: PriceList;
  chargedForMovie: ChargedPrices;
  chargedAtTheatre: ChargedPrices;
}): ShowLines {
  const section = (
    key: "tickets" | "canteen" | "parking" | "other",
    read: (list: PriceList) => { name: string; price: number | null; at?: number }[]
  ) => {
    const theatre = read(from.theatre);
    const here = new Map(read(from.movieHere).map((i) => [keyOf(i.name), i]));
    const everywhere = new Map(read(from.movieEverywhere).map((i) => [keyOf(i.name), i]));
    const usual = new Map(theatre.map((i) => [keyOf(i.name), i]));
    const names = new Map<string, string>();
    const add = (name: string) => {
      if (!names.has(keyOf(name))) names.set(keyOf(name), name);
    };
    theatre.forEach((i) => add(i.name));
    read(from.movieEverywhere).forEach((i) => add(i.name));
    read(from.movieHere).forEach((i) => add(i.name));
    // Something a rep added on a show carries on, until the office saves the
    // list again. Otherwise an item the office removes would keep coming back.
    for (const c of Object.values(from.chargedAtTheatre[key])) {
      if (from.theatreSavedAt === null || c.at > from.theatreSavedAt) add(c.name);
    }
    return [...names].slice(0, MAX_LINES).map(([k, name]) => {
      const h = here.get(k);
      const e = everywhere.get(k);
      const u = usual.get(k);
      const office = priced(h?.price, h?.at) ?? priced(e?.price, e?.at) ?? priced(u?.price, u?.at);
      const price = newest(office, from.chargedForMovie[key][k] ?? null) ?? from.chargedAtTheatre[key][k];
      return { name, price: price?.price ?? null };
    });
  };

  const items = (key: "tickets" | "canteen" | "other") =>
    section(key, (l) => l[key].map((i) => ({ name: i.item, price: i.price, at: i.at }))).map((l) => ({
      item: l.name,
      price: l.price,
      qty: null,
    }));
  const slots = new Map(from.theatre.parking.map((p) => [keyOf(p.type), p.slots]));
  return {
    tickets: items("tickets"),
    canteen: items("canteen"),
    parking: section("parking", (l) => l.parking.map((p) => ({ name: p.type, price: p.rate, at: p.at }))).map((l) => ({
      type: l.name,
      rate: l.price,
      vehicles: null,
      slots: slots.get(keyOf(l.name)) ?? null,
    })),
    other: items("other"),
  };
}
