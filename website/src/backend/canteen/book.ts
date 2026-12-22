import { query } from "@/backend/core/db";
import { walk, type ItemDay, type Stock } from "@/shared/canteen";
import { round2 } from "@/shared/money";

// The canteen book: each theatre's canteen stock, item by item, day by day. It is a library of its own: it
// reads only the exhibitor_canteen_ tables, and nothing about shows or the cash book reads them.
//
// No balance is stored. Each day is worked out from the first one, so correcting an old day or purchase puts
// every later day right by itself.

export type CanteenItem = { id: string; theatreId: string; name: string; unit: string; price: number; removed: boolean };

/** One item on one day: what was saved for it, what was bought, and the stock that comes to. */
export type CanteenRow = ItemDay &
  Stock & {
    theatreId: string;
    /** What one sold for that day. */
    price: number;
    sales: number;
    boughtAmount: number;
    /** Someone saved the day's stock. A day with only a purchase hasn't been. */
    saved: boolean;
  };

export type Purchase = {
  id: string;
  theatreId: string;
  date: string;
  itemId: string;
  item: string;
  unit: string;
  qty: number;
  amount: number;
  note: string;
  enteredBy: string;
  /** Null when an admin entered it. */
  managerId: string | null;
};

const num = (v: string | null) => (v === null ? null : Number(v));

export async function canteenItems(theatreIds: string[]): Promise<CanteenItem[]> {
  const rows = await query<{ id: string; theatre_id: string; name: string; unit: string; price: string; removed: boolean }>(
    `SELECT id, theatre_id, name, unit, price, removed_at IS NOT NULL AS removed
       FROM exhibitor_canteen_items WHERE theatre_id = ANY($1) ORDER BY lower(name), created_at`,
    [theatreIds]
  );
  return rows.map((r) => ({ id: r.id, theatreId: r.theatre_id, name: r.name, unit: r.unit, price: Number(r.price), removed: r.removed }));
}

/** Every item's days at these theatres up to a day, oldest first, and each item's closing on that day. */
export async function canteenRows(theatreIds: string[], to: string) {
  const [items, stock, bought] = await Promise.all([
    canteenItems(theatreIds),
    query<{ theatre_id: string; day: string; item_id: string; opening: string | null; sold: string; wasted: string; counted: string | null; price: string }>(
      `SELECT theatre_id, date::text AS day, item_id, opening, sold, wasted, counted, price
         FROM exhibitor_canteen_stock WHERE theatre_id = ANY($1) AND date <= $2`,
      [theatreIds, to]
    ),
    query<{ theatre_id: string; day: string; item_id: string; qty: string; amount: string }>(
      `SELECT theatre_id, date::text AS day, item_id, SUM(qty) AS qty, SUM(amount) AS amount
         FROM exhibitor_canteen_purchases WHERE theatre_id = ANY($1) AND date <= $2 GROUP BY 1, 2, 3`,
      [theatreIds, to]
    ),
  ]);
  const priceOf = new Map(items.map((i) => [i.id, i.price]));
  const days = new Map<string, ItemDay & { theatreId: string; price: number; boughtAmount: number; saved: boolean }>();
  for (const s of stock) {
    days.set(`${s.day}|${s.item_id}`, {
      date: s.day,
      itemId: s.item_id,
      theatreId: s.theatre_id,
      opening: num(s.opening),
      bought: 0,
      boughtAmount: 0,
      sold: Number(s.sold),
      wasted: Number(s.wasted),
      counted: num(s.counted),
      price: Number(s.price),
      saved: true,
    });
  }
  for (const b of bought) {
    const key = `${b.day}|${b.item_id}`;
    const day = days.get(key) ?? {
      date: b.day,
      itemId: b.item_id,
      theatreId: b.theatre_id,
      opening: null,
      bought: 0,
      boughtAmount: 0,
      sold: 0,
      wasted: 0,
      counted: null,
      price: priceOf.get(b.item_id) ?? 0,
      saved: false,
    };
    days.set(key, { ...day, bought: Number(b.qty), boughtAmount: Number(b.amount) });
  }
  const walked = walk([...days.values()]);
  const rows: CanteenRow[] = walked.days.map((d) => ({ ...d, sales: round2(d.sold * d.price) }));
  return { items, rows, closing: walked.closing };
}

/** Each item's closing before a day: what that day opens with. rows must be oldest first, as canteenRows gives them. */
export function closingBefore(rows: CanteenRow[], date: string) {
  const closing = new Map<string, number>();
  for (const r of rows) if (r.date < date) closing.set(r.itemId, r.closing);
  return closing;
}

/** What was bought at these theatres between two days, in the order it was entered. */
export async function canteenPurchases(theatreIds: string[], from: string, to: string): Promise<Purchase[]> {
  const rows = await query<{
    id: string;
    theatre_id: string;
    day: string;
    item_id: string;
    item: string | null;
    unit: string | null;
    qty: string;
    amount: string;
    note: string;
    entered_by: string;
    manager_id: string | null;
  }>(
    `SELECT p.id, p.theatre_id, p.date::text AS day, p.item_id, i.name AS item, i.unit, p.qty, p.amount, p.note, p.entered_by, p.manager_id
       FROM exhibitor_canteen_purchases p LEFT JOIN exhibitor_canteen_items i ON i.id = p.item_id
      WHERE p.theatre_id = ANY($1) AND p.date >= $2 AND p.date <= $3
      ORDER BY p.date, p.created_at, p.id`,
    [theatreIds, from, to]
  );
  return rows.map((r) => ({
    id: r.id,
    theatreId: r.theatre_id,
    date: r.day,
    itemId: r.item_id,
    item: r.item ?? "Removed item",
    unit: r.unit ?? "",
    qty: Number(r.qty),
    amount: Number(r.amount),
    note: r.note,
    enteredBy: r.entered_by,
    managerId: r.manager_id,
  }));
}
