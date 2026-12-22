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

/** One item over one day. */
export type Stock = {
  opening: number;
  bought: number;
  sold: number;
  wasted: number;
  /** What should be left. */
  expected: number;
  /** What the manager counted, when it wasn't what should be left. */
  counted: number | null;
  closing: number;
  /** Counted less expected: below 0 is stock missing, above 0 is stock found. */
  difference: number;
};

export function stockOf(opening: number, bought: number, sold: number, wasted: number, counted: number | null): Stock {
  const expected = round2(opening + bought - sold - wasted);
  const closing = counted ?? expected;
  return { opening, bought, sold, wasted, expected, counted, closing, difference: counted === null ? 0 : round2(counted - expected) };
}

/** What was saved and bought for one item on one day. opening null means the day before's closing. */
export type ItemDay = {
  date: string;
  itemId: string;
  opening: number | null;
  bought: number;
  sold: number;
  wasted: number;
  counted: number | null;
};

/**
 * Every item's days in date order, each opening with the closing before it. Also gives each item's last closing,
 * which is what the next day opens with.
 */
export function walk<T extends ItemDay>(days: T[]): { days: (T & Stock)[]; closing: Map<string, number> } {
  const closing = new Map<string, number>();
  const out = [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const stock = stockOf(d.opening ?? closing.get(d.itemId) ?? 0, d.bought, d.sold, d.wasted, d.counted);
      closing.set(d.itemId, stock.closing);
      return { ...d, ...stock };
    });
  return { days: out, closing };
}
