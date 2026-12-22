import crypto from "crypto";
import type { PoolClient } from "pg";
import { addDays, todayInIndia } from "@/backend/core/days";
import { changeMoney } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import type { Enterer } from "@/backend/shows/save";
import { openTheatre } from "@/backend/theatres";
import { isUnit, readQty } from "@/shared/canteen";
import { canteenItems, canteenRows, closingBefore } from "./book";

// Changing a theatre's canteen book, whoever does it: a manager for their theatre, or an admin.

/** How far back a manager can change the canteen book. The app goes back as many days. */
export const CANTEEN_DAYS = 7;
export const canteenFrom = () => addDays(todayInIndia(), -CANTEEN_DAYS);

function dayFor(who: Enterer, v: unknown) {
  const date = isoDate(v);
  if (date > todayInIndia()) throw new Problem("You can't fill the canteen book for a day that hasn't come yet.");
  if (who.managerId && date < canteenFrom()) throw new Problem(`You can go back ${CANTEEN_DAYS} days. Ask the admin to change an older one.`);
  return date;
}

function qty(v: unknown, what: string) {
  const read = readQty(v, what);
  if (!read.ok) throw new Problem(read.error);
  return read.value;
}

// ---- Items ----

function readItem(body: Record<string, unknown>) {
  const name = words(body.name, 60);
  if (!name) throw new Problem("Type the item's name, such as Popcorn or Tea.");
  if (!isUnit(body.unit)) throw new Problem("Choose what the item is counted in.");
  return { name, unit: body.unit, price: readMoney(body.price, "Selling price") };
}

async function nameFree(db: PoolClient, theatreId: string, name: string, except = "") {
  const { rows } = await db.query(
    "SELECT 1 FROM exhibitor_canteen_items WHERE theatre_id = $1 AND lower(name) = lower($2) AND removed_at IS NULL AND id <> $3",
    [theatreId, name, except]
  );
  if (rows.length) throw new Problem(`There's already an item called ${name}.`, 409);
}

async function insertItem(db: PoolClient, theatreId: string, item: ReturnType<typeof readItem>) {
  await nameFree(db, theatreId, item.name);
  const id = "item-" + crypto.randomBytes(6).toString("hex");
  await db.query("INSERT INTO exhibitor_canteen_items (id, theatre_id, name, unit, price) VALUES ($1,$2,$3,$4,$5)", [id, theatreId, item.name, item.unit, item.price]);
  return id;
}

async function itemHere(db: PoolClient, theatreId: string, id: unknown) {
  const { rows } = await db.query<{ name: string; removed: boolean }>(
    "SELECT name, removed_at IS NOT NULL AS removed FROM exhibitor_canteen_items WHERE id = $1 AND theatre_id = $2",
    [String(id ?? ""), theatreId]
  );
  if (!rows[0] || rows[0].removed) throw new Problem("Choose an item of this canteen.", 404);
  return rows[0].name;
}

export async function addCanteenItem(theatreId: string, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const item = readItem(body);
  return { id: await changeMoney((db) => insertItem(db, theatreId, item)) };
}

/** A new price counts from the next time a day is saved. Days already saved keep the price they had. */
export async function editCanteenItem(theatreId: string, id: string, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const item = readItem(body);
  await changeMoney(async (db) => {
    await itemHere(db, theatreId, id);
    await nameFree(db, theatreId, item.name, id);
    await db.query("UPDATE exhibitor_canteen_items SET name = $2, unit = $3, price = $4 WHERE id = $1", [id, item.name, item.unit, item.price]);
  });
  return { ok: true };
}

/** Takes it off the list. Days it was on still show it. */
export async function removeCanteenItem(theatreId: string, id: string) {
  await openTheatre(theatreId);
  await changeMoney(async (db) => {
    await itemHere(db, theatreId, id);
    await db.query("UPDATE exhibitor_canteen_items SET removed_at = now() WHERE id = $1", [id]);
  });
  return { ok: true };
}

// ---- Purchases ----

function readPurchase(who: Enterer, body: Record<string, unknown>) {
  const many = qty(body.qty, "How many");
  if (!many) throw new Problem("Type how many were bought.");
  const amount = readMoney(body.amount, "Price paid");
  if (!amount) throw new Problem("Type what was paid for them.");
  return { date: dayFor(who, body.date), qty: many, amount, note: words(body.note, 200) };
}

/** The item a purchase is for: one on the list, or a new one typed with it. */
async function itemFor(db: PoolClient, theatreId: string, body: Record<string, unknown>) {
  const fresh = body.newItem;
  if (fresh && typeof fresh === "object") return insertItem(db, theatreId, readItem(fresh as Record<string, unknown>));
  await itemHere(db, theatreId, body.itemId);
  return String(body.itemId);
}

/** A purchase this person may change. */
async function ownPurchase(db: PoolClient, theatreId: string, id: string, who: Enterer) {
  const { rows } = await db.query<{ day: string; manager_id: string | null }>(
    "SELECT date::text AS day, manager_id FROM exhibitor_canteen_purchases WHERE id = $1 AND theatre_id = $2",
    [id, theatreId]
  );
  if (!rows[0]) throw new Problem("This purchase was already removed. Go back and look again.", 409);
  if (who.managerId && !rows[0].manager_id) throw new Problem("The admin entered this, so only the admin can change it.", 403);
  dayFor(who, rows[0].day);
}

export async function addCanteenPurchase(theatreId: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const p = readPurchase(who, body);
  await changeMoney(async (db) => {
    const itemId = await itemFor(db, theatreId, body);
    await db.query(
      `INSERT INTO exhibitor_canteen_purchases (id, theatre_id, date, item_id, qty, amount, note, entered_by, manager_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      ["buy-" + crypto.randomBytes(8).toString("hex"), theatreId, p.date, itemId, p.qty, p.amount, p.note, who.name, who.managerId]
    );
  });
  return { ok: true };
}

export async function editCanteenPurchase(theatreId: string, id: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const p = readPurchase(who, body);
  await changeMoney(async (db) => {
    await ownPurchase(db, theatreId, id, who);
    const itemId = await itemFor(db, theatreId, body);
    await db.query(
      "UPDATE exhibitor_canteen_purchases SET date = $2, item_id = $3, qty = $4, amount = $5, note = $6, entered_by = $7, manager_id = $8 WHERE id = $1",
      [id, p.date, itemId, p.qty, p.amount, p.note, who.name, who.managerId]
    );
  });
  return { ok: true };
}

export async function removeCanteenPurchase(theatreId: string, id: string, who: Enterer) {
  await openTheatre(theatreId);
  await changeMoney(async (db) => {
    await ownPurchase(db, theatreId, id, who);
    await db.query("DELETE FROM exhibitor_canteen_purchases WHERE id = $1", [id]);
  });
  return { ok: true };
}

// ---- A day's stock ----

/**
 * Saves the day's stock: { date, items: [{ itemId, opening, sold, wasted, closing }] }. An empty opening is the
 * day before's closing, and an empty closing is what should be left. Either is kept only when it's different.
 */
export async function saveCanteenStock(theatreId: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const date = dayFor(who, body.date);
  const typed = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  if (!typed.length) throw new Problem("Add an item first.");
  if (typed.length > 300) throw new Problem("That's too many items at once.");

  await changeMoney(async (db) => {
    const [items, { rows }] = await Promise.all([canteenItems([theatreId]), canteenRows([theatreId], date)]);
    const carried = closingBefore(rows, date);
    const bought = new Map(rows.filter((r) => r.date === date).map((r) => [r.itemId, r.bought]));
    const seen = new Set<string>();
    for (const t of typed) {
      const item = items.find((i) => i.id === t.itemId);
      if (!item) throw new Problem("One of these items isn't on this canteen's list any more. Go back and look again.", 409);
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const before = carried.get(item.id) ?? 0;
      const opening = qty(t.opening, `${item.name}, opening`) ?? before;
      const sold = qty(t.sold, `${item.name}, sold`) ?? 0;
      const wasted = qty(t.wasted, `${item.name}, wasted`) ?? 0;
      const expected = opening + (bought.get(item.id) ?? 0) - sold - wasted;
      if (expected < -0.001) {
        throw new Problem(`${item.name}: more was sold and wasted than there was. If some was bought today, add the purchase first.`);
      }
      const counted = qty(t.closing, `${item.name}, closing`);
      await db.query(
        `INSERT INTO exhibitor_canteen_stock (theatre_id, date, item_id, opening, sold, wasted, counted, price, saved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (theatre_id, date, item_id) DO UPDATE SET opening = $4, sold = $5, wasted = $6, counted = $7, price = $8, saved_by = $9, saved_at = now()`,
        [
          theatreId,
          date,
          item.id,
          Math.abs(opening - before) < 0.001 ? null : opening,
          sold,
          wasted,
          counted === null || Math.abs(counted - expected) < 0.001 ? null : counted,
          item.price,
          who.name,
        ]
      );
    }
  });
  return { ok: true };
}
