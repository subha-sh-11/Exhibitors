// What an exhibitor collects on a show: tickets by seat class, and one whole amount each for
// canteen, parking and other income.
//
// Pure rules shared by the server and the pages. No server-only imports.
//
// Ticket prices are the admin's and change from show to show, so every show keeps the price
// actually charged for each class.

import { ticketTax } from "./gst.ts";
import { round2 } from "./money.ts";

/** Tickets sold in one seat class. The price includes GST. */
export type TicketLine = { item: string; price: number | null; qty: number | null };
/** What one show sold. canteen, parking and other are what each collected in all, in whole rupees. */
export type ShowSales = {
  tickets: TicketLine[];
  canteen: number;
  parking: number;
  other: number;
  /** The part of all this that was paid online, in whole rupees. The rest is cash. */
  online: number;
  /** Every ticket to a 3D show carries 18% GST. */
  is3d: boolean;
  /** The maintenance charge in each ticket's price, kept from when the show was entered. */
  mc: number;
};
/** income is everything collected, GST still in it. ticketNett is what the distributor's share is worked out on. */
export type ShowTotals = {
  ticketTotal: number;
  ticketGst: number;
  ticketNett: number;
  canteenTotal: number;
  parkingTotal: number;
  otherTotal: number;
  income: number;
};

export const NOTHING_SOLD: ShowSales = { tickets: [], canteen: 0, parking: 0, other: 0, online: 0, is3d: false, mc: 0 };

/** The three single amounts, in the order they're asked for. */
export const AMOUNTS = [
  { key: "canteen", title: "Canteen" },
  { key: "parking", title: "Parking" },
  { key: "other", title: "Other income" },
] as const;

export type TicketPrice = { item: string; price: number | null };
/** A theatre's usual ticket prices, or a movie's own. */
export type PriceList = { tickets: TicketPrice[] };

export const STARTER_LIST: PriceList = { tickets: ["Balcony", "First class"].map((item) => ({ item, price: null })) };
export const EMPTY_LIST: PriceList = { tickets: [] };

export const MAX_LINES = 40;
export const MAX_NAME = 60;
export const MAX_PRICE = 100000; // ₹ for one ticket
export const MAX_COUNT = 100000; // tickets in one class of one show
export const MAX_AMOUNT = 10000000; // ₹ from the canteen, parking or other income of one show

const keyOf = (name: string) => name.toLowerCase();

export const lineAmount = (price: number | null | undefined, count: number | null | undefined) =>
  round2((Number(price) || 0) * (Number(count) || 0));

export const ticketsSold = (lines: TicketLine[]) => lines.reduce((s, l) => s + (Number(l.qty) || 0), 0);

export function showTotals(sales: ShowSales): ShowTotals {
  const { gross: ticketTotal, gst: ticketGst, nett: ticketNett } = ticketTax(sales.tickets, sales.is3d, sales.mc);
  return {
    ticketTotal,
    ticketGst,
    ticketNett,
    canteenTotal: sales.canteen,
    parkingTotal: sales.parking,
    otherTotal: sales.other,
    income: round2(ticketTotal + sales.canteen + sales.parking + sales.other),
  };
}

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

function rowsOf(input: unknown): Result<Record<string, unknown>[]> {
  if (input === undefined || input === null) return { ok: true, value: [] };
  if (!Array.isArray(input)) return fail("The tickets can't be read.");
  if (input.length > MAX_LINES) return fail(`At most ${MAX_LINES} seat classes.`);
  return { ok: true, value: input.map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>) : {})) };
}

/**
 * The tickets of one show, by seat class. With prices, each class is charged at the price listed there
 * and only the number sold is read, so what a phone sends can't change a price. Without it, the admin's
 * own prices are read. Untouched classes are dropped.
 */
export function readTickets(input: unknown, prices?: TicketPrice[]): Result<TicketLine[]> {
  const rows = rowsOf(input);
  if (!rows.ok) return rows;
  const listed = prices && new Map(prices.map((p) => [keyOf(p.item), p]));
  const out: TicketLine[] = [];
  const seen = new Set<string>();
  for (const r of rows.value) {
    const typed = cleanName(r.item);
    const known = listed?.get(keyOf(typed));
    const item = known?.item ?? typed;
    const qty = num(r.qty);
    const price = listed ? (known?.price ?? null) : num(r.price);
    if (!qty && !Number.isNaN(qty) && price === null) continue;
    if (!item) return fail("Every ticket line needs a seat class.");
    if (seen.has(keyOf(item))) return fail(`"${item}" is listed twice under tickets.`);
    seen.add(keyOf(item));
    if (listed && !known) return fail(`${item} isn't a seat class at this theatre any more. Go back and open the show again.`);
    if (qty !== null && (!Number.isInteger(qty) || qty < 0)) return fail(`${item} tickets sold must be a whole number, 0 or more.`);
    if (qty !== null && qty > MAX_COUNT) return fail(`${item} tickets sold looks too high.`);
    const bad = priceError(price, `The price of ${item}`);
    if (bad) return fail(bad);
    if (qty && price === null) return fail(listed ? `${item} has no ticket price yet. Ask the admin to set it.` : `Enter the price charged for ${item}.`);
    out.push({ item, price: price === null ? null : round2(price), qty: qty ?? 0 });
  }
  return { ok: true, value: out };
}

/** What the canteen, parking or other income collected in all: whole rupees. Empty counts as 0. */
export function readAmount(input: unknown, what: string): Result<number> {
  const n = num(input) ?? 0;
  if (!Number.isInteger(n) || n < 0) return fail(`${what} must be a whole number, such as 12500.`);
  if (n > MAX_AMOUNT) return fail(`${what} looks too high. Check it.`);
  return { ok: true, value: n };
}

/** How much of what a show collected was paid online. */
export function readOnline(input: unknown, collected: number): Result<number> {
  const amount = readAmount(input, "Paid online");
  if (amount.ok && amount.value > collected) return fail("Paid online can't be more than the show collected.");
  return amount;
}

/** The admin's ticket prices for a theatre or a movie. */
export function readPriceList(input: unknown): Result<PriceList> {
  const rows = rowsOf((input && typeof input === "object" ? (input as Record<string, unknown>) : {}).tickets);
  if (!rows.ok) return rows;
  const tickets: TicketPrice[] = [];
  for (const r of rows.value) {
    const item = cleanName(r.item);
    const price = num(r.price);
    if (!item && price === null) continue;
    if (!item) return fail("Every seat class needs a name.");
    if (tickets.some((t) => keyOf(t.item) === keyOf(item))) return fail(`"${item}" is listed twice.`);
    const bad = priceError(price, `The price of ${item}`);
    if (bad) return fail(bad);
    tickets.push({ item, price: price === null ? null : round2(price) });
  }
  return { ok: true, value: { tickets } };
}

// ---- What a new show starts at ----

/**
 * The seat classes a new show opens with, and their prices: the movie's own at this theatre, else its
 * own at every theatre, else the theatre's usual one.
 */
export function startingTickets(from: { theatre: PriceList; movieHere: PriceList; movieEverywhere: PriceList }): TicketLine[] {
  const lists = [from.movieHere, from.movieEverywhere, from.theatre].map((l) => new Map(l.tickets.map((t) => [keyOf(t.item), t.price])));
  const names = new Map<string, string>();
  for (const t of [...from.theatre.tickets, ...from.movieEverywhere.tickets, ...from.movieHere.tickets]) {
    if (!names.has(keyOf(t.item))) names.set(keyOf(t.item), t.item);
  }
  return [...names].slice(0, MAX_LINES).map(([key, item]) => ({
    item,
    price: lists.map((l) => l.get(key)).find((p) => p !== null && p !== undefined) ?? null,
    qty: null,
  }));
}
