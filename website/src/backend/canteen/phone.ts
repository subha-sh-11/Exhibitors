import type { PhoneUser } from "@/backend/access/phone";
import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { enterer, reach } from "@/backend/shows/phone";
import { perHead, stockOf } from "@/shared/canteen";
import { round2 } from "@/shared/money";
import { canteenAudience, canteenPurchases, canteenRows, closingBefore } from "./book";
import {
  addCanteenItem,
  addCanteenPurchase,
  addStandardItems,
  canteenFrom,
  editCanteenItem,
  editCanteenPurchase,
  removeCanteenItem,
  removeCanteenPurchase,
  saveCanteenStock,
} from "./change";

// The canteen book on the phone app. A manager has their own theatres' canteens, an admin every theatre's.

/** One day of a theatre's canteen: every item's stock, and what was bought. */
export async function phoneCanteen(user: PhoneUser, theatreId: string, asked: string) {
  const theatre = await reach(user, theatreId);
  const date = isoDate(asked);
  const today = todayInIndia();
  if (date > today) throw new Problem("That day hasn't come yet.");
  const [{ items, rows }, purchases, audiences, [saved]] = await Promise.all([
    canteenRows([theatreId], date),
    canteenPurchases([theatreId], date, date),
    canteenAudience([theatreId], date, date),
    query<{ by: string; at: Date }>(
      "SELECT saved_by AS by, saved_at AS at FROM exhibitor_canteen_stock WHERE theatre_id = $1 AND date = $2 ORDER BY saved_at DESC LIMIT 1",
      [theatreId, date]
    ),
  ]);
  const carried = closingBefore(rows, date);
  const onDay = new Map(rows.filter((r) => r.date === date).map((r) => [r.itemId, r]));
  const open = !user.managerId || date >= canteenFrom();
  const list = items
    .filter((i) => !i.removed || onDay.has(i.id))
    .map((i) => {
      const r = onDay.get(i.id);
      const nothing = { opening: carried.get(i.id) ?? 0, bought: 0, sold: 0, used: 0, wasted: 0, counted: null, fresh: false };
      const { opening, bought, sold, used, wasted, expected, counted, closing, difference } = r ?? stockOf(nothing);
      // Saving uses the item's price now, so a day that can still be saved shows that. An older day keeps its own.
      const price = open || !r ? i.price : r.price;
      return {
        id: i.id,
        name: i.name,
        unit: i.unit,
        price,
        kind: i.kind,
        madeFrom: i.madeFrom,
        makes: i.makes,
        removed: i.removed,
        /** What the day before closed at. */
        carried: carried.get(i.id) ?? 0,
        ...{ opening, bought, sold, used, wasted, expected, counted, closing, difference },
        /** What its purchases add up to. When there are any, received can't be typed. */
        purchased: r?.purchased ?? 0,
        boughtAmount: r?.boughtAmount ?? 0,
        sales: round2(sold * price),
        saved: !!r?.saved,
      };
    });
  const sales = round2(list.reduce((n, i) => n + i.sales, 0));
  const audience = audiences.get(`${theatreId}|${date}`) ?? 0;
  return {
    theatre: { id: theatre.id, name: theatre.name },
    date,
    today,
    canChange: open,
    saved: saved ? { by: saved.by, at: saved.at.toISOString() } : null,
    items: list,
    purchases: purchases.map(({ managerId, ...p }) => ({ ...p, canChange: open && (!user.managerId || !!managerId) })),
    totals: {
      bought: round2(purchases.reduce((n, p) => n + p.amount, 0)),
      sales,
      /** Tickets sold that day, and what each person spent here. */
      audience,
      perHead: perHead(sales, audience),
    },
  };
}

export async function phoneSaveCanteen(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return saveCanteenStock(theatreId, enterer(user), body);
}

export async function phoneAddCanteenItem(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return addCanteenItem(theatreId, body);
}

export async function phoneStandardItems(user: PhoneUser, theatreId: string) {
  await reach(user, theatreId);
  return addStandardItems(theatreId);
}

export async function phoneEditCanteenItem(user: PhoneUser, theatreId: string, id: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return editCanteenItem(theatreId, id, body);
}

export async function phoneRemoveCanteenItem(user: PhoneUser, theatreId: string, id: string) {
  await reach(user, theatreId);
  return removeCanteenItem(theatreId, id);
}

export async function phoneAddPurchase(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return addCanteenPurchase(theatreId, enterer(user), body);
}

export async function phoneEditPurchase(user: PhoneUser, theatreId: string, id: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return editCanteenPurchase(theatreId, id, enterer(user), body);
}

export async function phoneRemovePurchase(user: PhoneUser, theatreId: string, id: string) {
  await reach(user, theatreId);
  return removeCanteenPurchase(theatreId, id, enterer(user));
}
