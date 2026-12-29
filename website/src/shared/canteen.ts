// The canteen book's rules, shared by the server and the pages. No server-only imports.
//
// Each item's stock is worked out day by day: a day opens with what the day before closed at, adds what was
// bought, and takes away what was sold and wasted. That is what should be left. If the manager counts something
// else, the count is the closing, and the difference shows.

import { round2 } from "./money.ts";

/** What an item is counted in. The phone app has the same list, in src/api.ts. */
export const UNITS = ["pcs", "packets", "bottles", "cups", "plates", "kg", "litres", "boxes"] as const;
export type Unit = (typeof UNITS)[number];
export const isUnit = (v: unknown): v is Unit => UNITS.includes(v as Unit);

export const MAX_QTY = 1_000_000;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** A number of an item. Empty is null. Two decimals at most, for kg and litres. */
export function readQty(v: unknown, what: string): Result<number | null> {
  if (v === "" || v === null || v === undefined) return { ok: true, value: null };
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+(\.\d{1,2})?$/.test(v.trim()) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > MAX_QTY || round2(n) !== n) return { ok: false, error: `${what} must be a number, such as 12 or 2.5.` };
  return { ok: true, value: n };
}

/**
 * The three kinds of item, as the canteen's own Excel sheet has them. Stock is sold and what's left is there
 * tomorrow. Fresh food can't be kept, so what isn't sold is dumped. Raw material isn't sold itself: it goes
 * down by itself as the things made from it are sold. The phone app has the same list, in src/api.ts.
 */
export const KINDS = [
  { key: "stock", title: "Sold from stock", hint: "Cups, water, chips. What isn't sold is there tomorrow." },
  { key: "fresh", title: "Fresh food", hint: "Puffs, samosa. What isn't sold today is dumped." },
  { key: "raw", title: "Raw material", hint: "Maize, Coke box. It goes down by itself as things made from it are sold." },
] as const;
export type Kind = (typeof KINDS)[number]["key"];
export const isKind = (v: unknown): v is Kind => KINDS.some((k) => k.key === v);

/** Raw material used comes from a division, such as 66 popcorns at 8.5 a kg, so stock keeps four decimals. */
const round4 = (n: number) => Math.round(n * 1e4) / 1e4 || 0;
/** Typed numbers have two decimals, so stock closer than that is the same number. */
export const sameQty = (a: number, b: number) => Math.abs(a - b) < 0.006;

/** What went into one item on one day. */
export type Went = {
  opening: number;
  bought: number;
  sold: number;
  /** Raw material that went into what was sold. */
  used: number;
  wasted: number;
  counted: number | null;
  /** Fresh food on a day that was saved: nothing is left over. */
  fresh: boolean;
};

/** One item over one day. */
export type Stock = Omit<Went, "fresh"> & {
  /** What should be left. */
  expected: number;
  closing: number;
  /** Counted less expected: below 0 is stock missing, above 0 is stock found. */
  difference: number;
};

export function stockOf({ opening, bought, sold, used, counted, fresh, ...w }: Went): Stock {
  const left = round4(opening + bought - sold - used);
  if (fresh) return { opening, bought, sold, used, wasted: Math.max(0, left), counted: null, expected: Math.min(0, left), closing: 0, difference: 0 };
  const expected = round4(left - w.wasted);
  const closing = counted ?? expected;
  return { opening, bought, sold, used, wasted: w.wasted, expected, counted, closing, difference: round4(closing - expected) };
}

/** Raw material used by what was sold: 66 sold at 8.5 from one is 7.76. */
export function usedBy(sales: { madeFrom: string | null; makes: number; sold: number }[]): Map<string, number> {
  const used = new Map<string, number>();
  for (const s of sales) if (s.madeFrom && s.makes > 0 && s.sold) used.set(s.madeFrom, (used.get(s.madeFrom) ?? 0) + s.sold / s.makes);
  return new Map([...used].map(([id, n]) => [id, round4(n)]));
}

/** What was saved and bought for one item on one day. opening null means the day before's closing. */
export type ItemDay = Omit<Went, "opening"> & { date: string; itemId: string; opening: number | null };

/**
 * Every item's days in date order, each opening with the closing before it. Also gives each item's last closing,
 * which is what the next day opens with.
 */
export function walk<T extends ItemDay>(days: T[]): { days: (Omit<T, "opening"> & Stock)[]; closing: Map<string, number> } {
  const closing = new Map<string, number>();
  const out = [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const stock = stockOf({ ...d, opening: d.opening ?? closing.get(d.itemId) ?? 0 });
      closing.set(d.itemId, stock.closing);
      return { ...d, ...stock };
    });
  return { days: out, closing };
}

/** What each person in the audience spent at the canteen. Null when no tickets were sold. */
export const perHead = (sales: number, audience: number) => (audience ? round2(sales / audience) : null);
