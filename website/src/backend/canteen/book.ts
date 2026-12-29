import { query } from "@/backend/core/db";
import { usedBy, walk, type ItemDay, type Kind, type Stock } from "@/shared/canteen";
import type { ParkingRates, VehicleKey, VehicleLine } from "@/shared/lines";
import { round2 } from "@/shared/money";

// The canteen book: each theatre's canteen stock, item by item, day by day. It is a library of its own: it
// reads only the exhibitor_canteen_ tables, and from the shows the tickets sold and what was parked. Nothing about
// shows or the cash book reads it.
//
// No balance is stored. Each day is worked out from the first one, so correcting an old day or purchase puts
// every later day right by itself.

export type CanteenItem = {
  id: string;
  theatreId: string;
  name: string;
  unit: string;
  price: number;
  kind: Kind;
  /** The raw item it's made from, and how many one of that makes. */
  madeFrom: string | null;
  makes: number;
  removed: boolean;
};

/** One item on one day: what was saved for it, what was bought, and the stock that comes to. */
type Kept = {
  theatreId: string;
  /** What one sold for that day. */
  price: number;
  boughtAmount: number;
  /** How many of those bought have a price, for what one cost. */
  priced: number;
  /** What the purchases add up to. When there are any, they are what was bought and received isn't counted. */
  purchased: number;
  received: number;
  madeFrom: string | null;
  makes: number;
  /** Someone saved the day's stock. A day with only a purchase hasn't been. */
  saved: boolean;
};
export type CanteenRow = Omit<ItemDay, "opening"> & Stock & Kept & { sales: number };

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

/** The items in the order of the canteen's sheet: what's sold from stock, fresh food, then raw material. */
export async function canteenItems(theatreIds: string[]): Promise<CanteenItem[]> {
  const rows = await query<{ id: string; theatre_id: string; name: string; unit: string; price: string; kind: Kind; made_from: string | null; makes: string | null; removed: boolean }>(
    `SELECT id, theatre_id, name, unit, price, kind, made_from, makes, removed_at IS NOT NULL AS removed
       FROM exhibitor_canteen_items WHERE theatre_id = ANY($1)
      ORDER BY array_position(ARRAY['stock','fresh','raw'], kind), position, lower(name), created_at`,
    [theatreIds]
  );
  return rows.map((r) => ({
    id: r.id,
    theatreId: r.theatre_id,
    name: r.name,
    unit: r.unit,
    price: Number(r.price),
    kind: r.kind,
    madeFrom: r.made_from,
    makes: Number(r.makes ?? 0),
    removed: r.removed,
  }));
}

/** Every item's days at these theatres up to a day, oldest first, and each item's closing on that day. */
export async function canteenRows(theatreIds: string[], to: string) {
  const [items, stock, bought] = await Promise.all([
    canteenItems(theatreIds),
    query<{
      theatre_id: string;
      day: string;
      item_id: string;
      opening: string | null;
      received: string;
      sold: string;
      wasted: string;
      counted: string | null;
      price: string;
      fresh: boolean;
      made_from: string | null;
      makes: string | null;
    }>(
      `SELECT theatre_id, date::text AS day, item_id, opening, received, sold, wasted, counted, price, fresh, made_from, makes
         FROM exhibitor_canteen_stock WHERE theatre_id = ANY($1) AND date <= $2`,
      [theatreIds, to]
    ),
    query<{ theatre_id: string; day: string; item_id: string; qty: string; priced: string; amount: string }>(
      `SELECT theatre_id, date::text AS day, item_id, SUM(qty) AS qty, COALESCE(SUM(qty) FILTER (WHERE amount > 0), 0) AS priced, SUM(amount) AS amount
         FROM exhibitor_canteen_purchases WHERE theatre_id = ANY($1) AND date <= $2 GROUP BY 1, 2, 3`,
      [theatreIds, to]
    ),
  ]);
  const itemOf = new Map(items.map((i) => [i.id, i]));
  const days = new Map<string, ItemDay & Kept>();
  /** The item's day, started empty if nothing was saved for it. */
  const dayOf = (theatreId: string, date: string, itemId: string) => {
    const key = `${date}|${itemId}`;
    const day = days.get(key) ?? {
      ...{ date, itemId, theatreId, opening: null, bought: 0, boughtAmount: 0, priced: 0, purchased: 0, received: 0 },
      ...{ sold: 0, used: 0, wasted: 0, counted: null, fresh: false, madeFrom: null, makes: 0 },
      price: itemOf.get(itemId)?.price ?? 0,
      saved: false,
    };
    days.set(key, day);
    return day;
  };
  for (const s of stock) {
    Object.assign(dayOf(s.theatre_id, s.day, s.item_id), {
      opening: num(s.opening),
      bought: Number(s.received),
      received: Number(s.received),
      sold: Number(s.sold),
      wasted: Number(s.wasted),
      counted: num(s.counted),
      price: Number(s.price),
      fresh: s.fresh,
      madeFrom: s.made_from,
      makes: Number(s.makes ?? 0),
      saved: true,
    });
  }
  for (const b of bought) {
    const qty = Number(b.qty);
    Object.assign(dayOf(b.theatre_id, b.day, b.item_id), { bought: qty, purchased: qty, priced: Number(b.priced), boughtAmount: Number(b.amount) });
  }
  // Raw material goes down by what was sold that day, even if nobody touched the raw item itself.
  const soldOn = new Map<string, (ItemDay & Kept)[]>();
  for (const d of days.values()) if (d.madeFrom) soldOn.set(d.date, [...(soldOn.get(d.date) ?? []), d]);
  for (const [date, sold] of soldOn) {
    for (const [rawId, used] of usedBy(sold)) {
      const from = sold.find((d) => d.madeFrom === rawId)!;
      dayOf(from.theatreId, date, rawId).used = used;
    }
  }
  const walked = walk([...days.values()]);
  const rows: CanteenRow[] = walked.days.map((d) => ({ ...d, sales: round2(d.sold * d.price) }));
  return { items, rows, closing: walked.closing };
}

/** What one show took for parking on one day, with every screen's added together. */
export type ParkingShow = { date: string; label: string; time: string; amount: number; rates: Partial<ParkingRates>; mixed: boolean } & Record<VehicleKey, number>;

/** One theatre's parking, show by show. */
export async function canteenParking(theatreId: string, from: string, to: string): Promise<ParkingShow[]> {
  const rows = await query<{ day: string; label: string; time: string | null; amount: string; vehicles: VehicleLine[] }>(
    `SELECT date::text AS day, label, time, parking_total AS amount, vehicles FROM exhibitor_shows
      WHERE theatre_id = $1 AND date >= $2 AND date <= $3 AND status IN ('SUBMITTED', 'APPROVED') AND parking_total > 0 ORDER BY date, time`,
    [theatreId, from, to]
  );
  const out = new Map<string, ParkingShow>();
  for (const r of rows) {
    const key = `${r.day}|${r.label}`;
    const show = out.get(key) ?? { date: r.day, label: r.label, time: r.time ?? "", amount: 0, rates: {}, mixed: false, car: 0, auto: 0, bike: 0, cycle: 0 };
    show.amount = round2(show.amount + Number(r.amount));
    // An amount typed as one total, or two rates for one vehicle, can't be worked out from the counts.
    if (!r.vehicles.length) show.mixed = true;
    for (const v of r.vehicles) {
      if (show.rates[v.key] !== undefined && show.rates[v.key] !== v.rate) show.mixed = true;
      show.rates[v.key] = v.rate;
      show[v.key] += v.qty;
    }
    out.set(key, show);
  }
  return [...out.values()];
}

/** Tickets sold at each theatre each day, as "theatre|day": the audience. */
export async function canteenAudience(theatreIds: string[], from: string, to: string) {
  const rows = await query<{ theatre_id: string; day: string; n: string }>(
    `SELECT s.theatre_id, s.date::text AS day, SUM((t->>'qty')::numeric) AS n
       FROM exhibitor_shows s, jsonb_array_elements(s.tickets) t
      WHERE s.theatre_id = ANY($1) AND s.date >= $2 AND s.date <= $3 AND s.status IN ('SUBMITTED', 'APPROVED')
      GROUP BY 1, 2`,
    [theatreIds, from, to]
  );
  return new Map(rows.map((r) => [`${r.theatre_id}|${r.day}`, Number(r.n)]));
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
