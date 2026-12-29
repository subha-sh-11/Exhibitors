import crypto from "crypto";
import type { PoolClient } from "pg";
import { addDays, todayInIndia } from "@/backend/core/days";
import { changeMoney } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import type { Enterer } from "@/backend/shows/save";
import { openTheatre } from "@/backend/theatres";
import { isKind, isUnit, readQty, sameQty, stockOf, usedBy, type Kind } from "@/shared/canteen";
import { canteenRows, closingBefore } from "./book";
import { STANDARD_ITEMS } from "./standard";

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
  const kind: Kind = isKind(body.kind) ? body.kind : "stock";
  const madeFrom = kind !== "raw" && body.madeFrom ? String(body.madeFrom) : null;
  const makes = madeFrom ? qty(body.makes, "How many one makes") : null;
  if (madeFrom && !makes) throw new Problem("Type how many are made from one, such as 8.5 popcorns from a kg.");
  return { name, unit: body.unit, price: kind === "raw" ? 0 : readMoney(body.price, "Selling price"), kind, madeFrom, makes };
}
type Item = ReturnType<typeof readItem>;

async function rawHere(db: PoolClient, theatreId: string, id: string | null) {
  if (!id) return;
  const { rows } = await db.query("SELECT 1 FROM exhibitor_canteen_items WHERE id = $1 AND theatre_id = $2 AND kind = 'raw' AND removed_at IS NULL", [id, theatreId]);
  if (!rows.length) throw new Problem("Choose what it's made from again. That raw material isn't on this canteen's list.", 409);
}

async function nameFree(db: PoolClient, theatreId: string, name: string, except = "") {
  const { rows } = await db.query(
    "SELECT 1 FROM exhibitor_canteen_items WHERE theatre_id = $1 AND lower(name) = lower($2) AND removed_at IS NULL AND id <> $3",
    [theatreId, name, except]
  );
  if (rows.length) throw new Problem(`There's already an item called ${name}.`, 409);
}

/** Adds it at the end of the list. */
async function insertItem(db: PoolClient, theatreId: string, item: Item) {
  await nameFree(db, theatreId, item.name);
  await rawHere(db, theatreId, item.madeFrom);
  const id = "item-" + crypto.randomBytes(6).toString("hex");
  await db.query(
    `INSERT INTO exhibitor_canteen_items (id, theatre_id, name, unit, price, kind, made_from, makes, position)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, (SELECT COALESCE(MAX(position), 0) + 1 FROM exhibitor_canteen_items WHERE theatre_id = $2))`,
    [id, theatreId, item.name, item.unit, item.price, item.kind, item.madeFrom, item.makes]
  );
  return id;
}

async function itemHere(db: PoolClient, theatreId: string, id: unknown) {
  const { rows } = await db.query<{ name: string; kind: Kind; removed: boolean }>(
    "SELECT name, kind, removed_at IS NOT NULL AS removed FROM exhibitor_canteen_items WHERE id = $1 AND theatre_id = $2",
    [String(id ?? ""), theatreId]
  );
  if (!rows[0] || rows[0].removed) throw new Problem("Choose an item of this canteen.", 404);
  return rows[0];
}

export async function addCanteenItem(theatreId: string, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const item = readItem(body);
  return { id: await changeMoney((db) => insertItem(db, theatreId, item)) };
}

/** Adds the usual list, for a canteen starting out. An item already there by name is left as it is. */
export async function addStandardItems(theatreId: string) {
  await openTheatre(theatreId);
  return changeMoney(async (db) => {
    const { rows } = await db.query<{ id: string; name: string; kind: Kind }>(
      "SELECT id, lower(name) AS name, kind FROM exhibitor_canteen_items WHERE theatre_id = $1 AND removed_at IS NULL",
      [theatreId]
    );
    const have = new Map(rows.map((r) => [r.name, r]));
    let added = 0;
    // Raw material first, so what's made from it can point at it. The list still shows each kind together.
    for (const s of [...STANDARD_ITEMS].sort((a, b) => Number(b.kind === "raw") - Number(a.kind === "raw"))) {
      if (have.has(s.name.toLowerCase())) continue;
      const raw = s.from ? have.get(s.from.toLowerCase()) : undefined;
      const from = raw?.kind === "raw" ? raw.id : null;
      const id = await insertItem(db, theatreId, { name: s.name, unit: s.unit, price: s.price, kind: s.kind, madeFrom: from, makes: from ? (s.makes ?? null) : null });
      have.set(s.name.toLowerCase(), { id, name: s.name, kind: s.kind });
      added++;
    }
    return { added };
  });
}

/** A new price or recipe counts from the next time a day is saved. Days already saved keep the ones they had. */
export async function editCanteenItem(theatreId: string, id: string, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const item = readItem(body);
  await changeMoney(async (db) => {
    const now = await itemHere(db, theatreId, id);
    if ((now.kind === "raw") !== (item.kind === "raw")) {
      throw new Problem("Raw material can't become something that's sold, or the other way round. Remove it and add a new item.");
    }
    await nameFree(db, theatreId, item.name, id);
    await rawHere(db, theatreId, item.madeFrom);
    await db.query("UPDATE exhibitor_canteen_items SET name = $2, unit = $3, price = $4, kind = $5, made_from = $6, makes = $7 WHERE id = $1", [
      ...[id, item.name, item.unit, item.price],
      ...[item.kind, item.madeFrom, item.makes],
    ]);
  });
  return { ok: true };
}

/** Takes it off the list. Days it was on still show it. */
export async function removeCanteenItem(theatreId: string, id: string) {
  await openTheatre(theatreId);
  await changeMoney(async (db) => {
    await itemHere(db, theatreId, id);
    const { rows } = await db.query<{ name: string }>("SELECT name FROM exhibitor_canteen_items WHERE made_from = $1 AND removed_at IS NULL ORDER BY position", [id]);
    if (rows.length) throw new Problem(`${rows.map((r) => r.name).join(", ")} ${rows.length === 1 ? "is" : "are"} made from this. Change that first.`, 409);
    await db.query("UPDATE exhibitor_canteen_items SET removed_at = now() WHERE id = $1", [id]);
  });
  return { ok: true };
}

// ---- Purchases ----

function readPurchase(who: Enterer, body: Record<string, unknown>) {
  const many = qty(body.qty, "How many");
  if (!many) throw new Problem("Type how many were bought.");
  // Empty when there's no bill, such as stock the office sent.
  const amount = readMoney(body.amount, "Price paid");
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
 * Saves the day's stock: { date, items: [{ itemId, opening, received, sold, wasted, closing }] }. An empty opening is
 * the day before's closing, and an empty closing is what should be left. Either is kept only when it's different.
 * Received counts only when no purchase was entered for the item that day. What raw material was used, and what
 * fresh food was dumped, work themselves out.
 */
export async function saveCanteenStock(theatreId: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const date = dayFor(who, body.date);
  const typed = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  if (!typed.length) throw new Problem("Add an item first.");
  if (typed.length > 300) throw new Problem("That's too many items at once.");

  await changeMoney(async (db) => {
    const { items, rows } = await canteenRows([theatreId], date);
    const carried = closingBefore(rows, date);
    const onDay = new Map(rows.filter((r) => r.date === date).map((r) => [r.itemId, r]));
    const lines = new Map(
      typed.map((t) => {
        const item = items.find((i) => i.id === t.itemId);
        if (!item) throw new Problem("One of these items isn't on this canteen's list any more. Go back and look again.", 409);
        return [item.id, { t, item, sold: item.kind === "raw" ? 0 : (qty(t.sold, `${item.name}, sold`) ?? 0) }];
      })
    );
    const used = usedBy([
      ...[...lines.values()].map((l) => ({ madeFrom: l.item.madeFrom, makes: l.item.makes, sold: l.sold })),
      ...[...onDay.values()].filter((r) => !lines.has(r.itemId)),
    ]);
    for (const { t, item, sold } of lines.values()) {
      const { name } = item;
      const day = onDay.get(item.id);
      const before = carried.get(item.id) ?? 0;
      const fresh = item.kind === "fresh";
      const opening = (fresh ? null : qty(t.opening, `${name}, opening`)) ?? before;
      const received = day?.purchased ? 0 : (qty(t.received, `${name}, received`) ?? 0);
      const wasted = fresh ? 0 : (qty(t.wasted, `${name}, wasted`) ?? 0);
      const counted = fresh ? null : qty(t.closing, `${name}, closing`);
      const { expected } = stockOf({ opening, bought: day?.purchased || received, sold, used: used.get(item.id) ?? 0, wasted, counted: null, fresh });
      // Raw material is worked out from recipes, which are never exact, so it may go a little below nothing.
      if (item.kind !== "raw" && expected < -0.006) {
        throw new Problem(`${name}: more was sold and wasted than there was. If some came in today, type it in Received first.`);
      }
      await db.query(
        `INSERT INTO exhibitor_canteen_stock (theatre_id, date, item_id, opening, sold, wasted, counted, price, saved_by, received, fresh, made_from, makes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (theatre_id, date, item_id) DO UPDATE SET opening = $4, sold = $5, wasted = $6, counted = $7, price = $8, saved_by = $9,
           received = $10, fresh = $11, made_from = $12, makes = $13, saved_at = now()`,
        [
          ...[theatreId, date, item.id],
          ...[sameQty(opening, before) ? null : opening, sold, wasted, counted === null || sameQty(counted, expected) ? null : counted],
          ...[item.price, who.name, received, fresh, item.madeFrom, item.madeFrom ? item.makes : null],
        ]
      );
    }
  });
  return { ok: true };
}
