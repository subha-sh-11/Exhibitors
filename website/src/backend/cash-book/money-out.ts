import crypto from "crypto";
import type { PoolClient } from "pg";
import { todayInIndia } from "@/backend/core/days";
import { changeMoney } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import type { Enterer } from "@/backend/shows/save";
import { openTheatre } from "@/backend/theatres";
import { readMoneyOut } from "@/shared/cash";
import { MANAGER_DAYS, managerFrom } from "./book";

// Money going out of a theatre, whoever enters it: a manager for their theatre, or an admin.
//
// Nothing is overwritten. Removing one marks it, and correcting one marks it and adds the right one, so an
// admin can always see what was there before.

function dayFor(who: Enterer, v: unknown) {
  const date = isoDate(v);
  if (date > todayInIndia()) throw new Problem("You can't enter money out for a day that hasn't come yet.");
  if (who.managerId && date < managerFrom()) throw new Problem(`You can go back ${MANAGER_DAYS} days. Ask the admin to change an older one.`);
  return date;
}

function read(who: Enterer, body: Record<string, unknown>) {
  const typed = readMoneyOut(body);
  if (!typed.ok) throw new Problem(typed.error);
  return { ...typed.value, date: dayFor(who, body.date) };
}

async function add(db: PoolClient, theatreId: string, who: Enterer, entry: ReturnType<typeof read>) {
  const id = "out-" + crypto.randomBytes(8).toString("hex");
  await db.query(
    "INSERT INTO exhibitor_money_out (id, theatre_id, date, amount, kind, note, manager_id, entered_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    [id, theatreId, entry.date, entry.amount, entry.kind, entry.note, who.managerId, who.name]
  );
  return id;
}

/** Takes one off the book, if this person may. */
async function takeOff(db: PoolClient, theatreId: string, id: string, who: Enterer) {
  const { rows } = await db.query<{ day: string; manager_id: string | null; removed_at: Date | null }>(
    "SELECT date::text AS day, manager_id, removed_at FROM exhibitor_money_out WHERE id = $1 AND theatre_id = $2",
    [id, theatreId]
  );
  const [entry] = rows;
  if (!entry || entry.removed_at) throw new Problem("This was already changed or removed. Go back and look again.", 409);
  if (who.managerId && !entry.manager_id) throw new Problem("The admin entered this, so only the admin can change it.", 403);
  dayFor(who, entry.day);
  await db.query("UPDATE exhibitor_money_out SET removed_at = now(), removed_by = $2 WHERE id = $1", [id, who.name]);
}

export async function addMoneyOut(theatreId: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const entry = read(who, body);
  await changeMoney((db) => add(db, theatreId, who, entry));
  return { ok: true };
}

export async function correctMoneyOut(theatreId: string, id: string, who: Enterer, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  const entry = read(who, body);
  await changeMoney(async (db) => {
    await takeOff(db, theatreId, id, who);
    await db.query("UPDATE exhibitor_money_out SET replaced_by = $2 WHERE id = $1", [id, await add(db, theatreId, who, entry)]);
  });
  return { ok: true };
}

export async function removeMoneyOut(theatreId: string, id: string, who: Enterer) {
  await openTheatre(theatreId);
  await changeMoney((db) => takeOff(db, theatreId, id, who));
  return { ok: true };
}
