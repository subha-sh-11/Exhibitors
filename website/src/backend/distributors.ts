import crypto from "crypto";
import type { PoolClient } from "pg";
import { todayInIndia } from "@/backend/core/days";
import { changeMoney, query } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { PAYMENT_MODES } from "@/shared/deals";
import { round2 } from "@/shared/money";
import { listBookings, logMoney, type Booking } from "./bookings";

// Distributors, what each is owed, and what they've been paid.

export type Distributor = {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  area: string;
  gstin: string;
  pan: string;
  note: string;
  /** Switched off, nothing new can be booked from them. */
  active: boolean;
  /** Deleted: out of the lists, with their bookings and payments kept. */
  removed: boolean;
};

/**
 * hire includes its GST. paid is money sent, less money paid back.
 * balance is what's still owed. Below 0, the distributor holds an advance.
 */
export type Account = { hire: number; paid: number; tds: number; balance: number };

export type Payment = {
  id: string;
  distributorId: string;
  bookingId: string | null;
  direction: "paid" | "received";
  date: string;
  amount: number;
  tds: number;
  mode: string;
  reference: string;
  note: string;
  cancelled: { by: string; reason: string } | null;
};

const FIELDS = "id, name, contact, phone, email, area, gstin, pan, note, active";
const COLUMNS = `${FIELDS}, removed_at IS NOT NULL AS removed`;

type PaymentRow = {
  id: string;
  distributor_id: string;
  booking_id: string | null;
  direction: "paid" | "received";
  day: string;
  amount: string;
  tds: string;
  mode: string;
  reference: string;
  note: string;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
};

async function listPayments(distributorId?: string): Promise<Payment[]> {
  const rows = await query<PaymentRow>(
    `SELECT p.id, p.distributor_id, p.booking_id, p.direction, p.date::text AS day, p.amount, p.tds, p.mode, p.reference, p.note,
            p.cancelled_at, p.cancelled_by, p.cancel_reason
       FROM exhibitor_distributor_payments p
      ${distributorId ? "WHERE p.distributor_id = $1" : ""} ORDER BY p.date, p.created_at`,
    distributorId ? [distributorId] : []
  );
  return rows.map((r) => ({
    id: r.id,
    distributorId: r.distributor_id,
    bookingId: r.booking_id,
    direction: r.direction,
    date: r.day,
    amount: Number(r.amount),
    tds: Number(r.tds),
    mode: r.mode,
    reference: r.reference,
    note: r.note,
    cancelled: r.cancelled_at ? { by: r.cancelled_by ?? "", reason: r.cancel_reason ?? "" } : null,
  }));
}

function accountOf(bookings: Booking[], payments: Payment[]): Account {
  const live = payments.filter((p) => !p.cancelled);
  const hire = round2(bookings.reduce((n, b) => n + b.working.total, 0));
  const paid = round2(live.reduce((n, p) => n + (p.direction === "paid" ? p.amount : -p.amount), 0));
  const tds = round2(live.reduce((n, p) => n + p.tds, 0));
  return { hire, paid, tds, balance: round2(hire - paid - tds) };
}

export async function listDistributors() {
  const [rows, bookings, payments] = await Promise.all([
    query<Distributor>(`SELECT ${COLUMNS} FROM exhibitor_distributors WHERE removed_at IS NULL ORDER BY active DESC, lower(name)`),
    listBookings(),
    listPayments(),
  ]);
  return rows.map((d) => {
    const own = bookings.filter((b) => b.distributorId === d.id);
    return {
      ...d,
      bookings: own.length,
      movies: new Set(own.map((b) => b.movieId)).size,
      account: accountOf(own, payments.filter((p) => p.distributorId === d.id)),
    };
  });
}
export type DistributorRow = Awaited<ReturnType<typeof listDistributors>>[number];

async function findDistributor(id: string): Promise<Distributor> {
  const [row] = await query<Distributor>(`SELECT ${COLUMNS} FROM exhibitor_distributors WHERE id = $1`, [id]);
  if (!row) throw new Problem("That distributor doesn't exist.", 404);
  return row;
}

export type StatementLine = {
  key: string;
  date: string;
  text: string;
  detail: string;
  bookingId: string | null;
  /** Film hire with its GST, or money the distributor paid back. */
  owed: number;
  paid: number;
  tds: number;
  balance: number;
  paymentId: string | null;
};

/** Everything owed and paid, oldest first, with the balance after each line. */
function statementOf(bookings: Booking[], payments: Payment[]): StatementLine[] {
  const names = new Map(bookings.map((b) => [b.id, `${b.movieName}, ${b.theatreName}`]));
  const hires: Omit<StatementLine, "balance">[] = bookings.flatMap((b) =>
    b.working.lines
      .filter((l) => l.total !== 0)
      .map((l) => ({
        key: `${b.id}-${l.week}`,
        date: l.date,
        text: `${names.get(b.id)}${l.week ? `, week ${l.week}` : ""}`,
        detail: `${l.basis}${l.gst ? `, plus ${b.terms.gstRate}% GST` : ""}`,
        bookingId: b.id,
        owed: l.total,
        paid: 0,
        tds: 0,
        paymentId: null,
      }))
  );
  const money: Omit<StatementLine, "balance">[] = payments
    .filter((p) => !p.cancelled)
    .map((p) => ({
      key: p.id,
      date: p.date,
      text: p.direction === "paid" ? "Payment" : "Paid back by the distributor",
      detail: [p.mode, p.reference, p.bookingId ? `for ${names.get(p.bookingId) ?? "a booking"}` : "", p.note].filter(Boolean).join(", "),
      bookingId: p.bookingId,
      owed: p.direction === "received" ? p.amount : 0,
      paid: p.direction === "paid" ? p.amount : 0,
      tds: p.tds,
      paymentId: p.id,
    }));
  let balance = 0;
  return [...hires, ...money]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => {
      balance = round2(balance + l.owed - l.paid - l.tds);
      return { ...l, balance };
    });
}

export async function getDistributor(id: string) {
  const [distributor, bookings, payments, log] = await Promise.all([
    findDistributor(id),
    listBookings({ distributorId: id }),
    listPayments(id),
    query<{ id: string; what: string; who: string; at: Date }>(
      `SELECT l.id::text AS id, l.what, l.who, l.at FROM exhibitor_money_log l WHERE l.distributor_id = $1 ORDER BY l.id DESC LIMIT 100`,
      [id]
    ),
  ]);
  return {
    distributor,
    bookings,
    account: accountOf(bookings, payments),
    statement: statementOf(bookings, payments),
    cancelled: payments.filter((p) => p.cancelled),
    log: log.map((l) => ({ ...l, at: l.at.toISOString() })),
  };
}
export type DistributorDetail = Awaited<ReturnType<typeof getDistributor>>;

async function checkName(client: PoolClient, name: string, id: string) {
  const same = await client.query("SELECT 1 FROM exhibitor_distributors WHERE lower(name) = lower($1) AND id <> $2 AND removed_at IS NULL", [name, id]);
  if (same.rowCount) throw new Problem(`There's already a distributor called ${name}.`, 409);
}

export async function saveDistributor(id: string | null, body: Record<string, unknown>): Promise<Distributor> {
  const before = id ? await findDistributor(id) : null;
  if (before?.removed) throw new Problem("This distributor has been deleted. Bring them back first.", 409);
  const pick = (key: keyof Distributor, max: number) => words(key in body ? body[key] : before?.[key], max);
  const name = pick("name", 120);
  if (!name) throw new Problem("Enter the distributor's name.");
  const gstin = pick("gstin", 20).toUpperCase().replace(/\s/g, "");
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) {
    throw new Problem("That GSTIN isn't right. It has 15 letters and numbers, such as 36ABCDE1234F1Z5.");
  }
  // A GSTIN has the PAN inside it.
  const pan = pick("pan", 20).toUpperCase().replace(/\s/g, "") || gstin.slice(2, 12);
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) {
    throw new Problem("That PAN isn't right. It has 10 letters and numbers, such as ABCDE1234F.");
  }
  if (gstin && gstin.slice(2, 12) !== pan) throw new Problem("The PAN doesn't match the one inside the GSTIN.");
  const active = typeof body.active === "boolean" ? body.active : (before?.active ?? true);
  const key = id ?? "dist-" + crypto.randomBytes(5).toString("hex");
  const values = [
    key, name, pick("contact", 80), pick("phone", 30), pick("email", 120), pick("area", 80), gstin, pan, pick("note", 500), active,
  ];
  await changeMoney(async (client) => {
    await checkName(client, name, key);
    await client.query(
      id
        ? `UPDATE exhibitor_distributors SET name=$2, contact=$3, phone=$4, email=$5, area=$6, gstin=$7, pan=$8, note=$9, active=$10 WHERE id=$1`
        : `INSERT INTO exhibitor_distributors (${FIELDS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      values
    );
  });
  return findDistributor(key);
}

/** What's deleted, newest first, as the Distributors page lists it. */
export async function deletedDistributors() {
  const rows = await query<{ id: string; name: string; area: string; contact: string; at: Date }>(
    "SELECT id, name, area, contact, removed_at AS at FROM exhibitor_distributors WHERE removed_at IS NOT NULL ORDER BY removed_at DESC"
  );
  return rows.map((r) => ({ id: r.id, name: r.name, detail: [r.area, r.contact].filter(Boolean).join(", "), at: r.at.toISOString() }));
}

/** Takes a distributor out of the lists, or brings them back. Their bookings, statement and payments are kept. */
export async function setDistributorDeleted(id: string, deleted: boolean, by: string) {
  const d = await findDistributor(id);
  if (d.removed === deleted) return;
  await changeMoney(async (client) => {
    if (!deleted) await checkName(client, d.name, id);
    await client.query(`UPDATE exhibitor_distributors SET removed_at = ${deleted ? "now()" : "NULL"} WHERE id = $1`, [id]);
    await logMoney(client, id, deleted ? "Deleted the distributor" : "Brought the distributor back", by);
  });
}

export async function addPayment(distributorId: string, body: Record<string, unknown>, by: string) {
  await findDistributor(distributorId);
  const direction = body.direction === "received" ? "received" : "paid";
  const date = isoDate(body.date);
  if (date > todayInIndia()) throw new Problem("The payment date can't be in the future.");
  const amount = readMoney(body.amount, "The amount");
  const tds = direction === "paid" ? readMoney(body.tds, "The TDS") : 0;
  if (!amount && !tds) throw new Problem("Enter the amount.");
  const mode = String(body.mode ?? "");
  if (!PAYMENT_MODES.includes(mode)) throw new Problem("Choose how it was paid.");
  const reference = words(body.reference, 80);
  const bookingId = body.bookingId ? String(body.bookingId) : null;
  await changeMoney(async (client) => {
    if (bookingId) {
      const own = await client.query("SELECT 1 FROM exhibitor_bookings WHERE id = $1 AND distributor_id = $2", [bookingId, distributorId]);
      if (!own.rowCount) throw new Problem("That booking isn't from this distributor.");
    }
    // The same bank reference twice is nearly always one payment entered twice.
    if (reference) {
      const same = await client.query(
        `SELECT date::text AS date FROM exhibitor_distributor_payments
          WHERE distributor_id = $1 AND lower(reference) = lower($2) AND direction = $3 AND cancelled_at IS NULL LIMIT 1`,
        [distributorId, reference, direction]
      );
      if (same.rows[0]) throw new Problem(`Reference ${reference} is already on the payment of ${same.rows[0].date}.`, 409);
    }
    await client.query(
      `INSERT INTO exhibitor_distributor_payments (id, distributor_id, booking_id, direction, date, amount, tds, mode, reference, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        "pay-" + crypto.randomBytes(6).toString("hex"), distributorId, bookingId, direction, date, amount, tds, mode, reference,
        words(body.note, 300), by,
      ]
    );
    const what = `${direction === "paid" ? "Paid" : "Received back"} ${amount.toFixed(2)}${tds ? `, TDS ${tds.toFixed(2)}` : ""}`;
    await logMoney(client, distributorId, `${what} on ${date}, ${[mode, reference].filter(Boolean).join(", ")}`, by);
  });
  return getDistributor(distributorId);
}

/** A wrong payment is cancelled with a reason. It stops counting but stays on record. */
export async function cancelPayment(distributorId: string, body: Record<string, unknown>, by: string) {
  const reason = words(body.reason, 200);
  if (!reason) throw new Problem("Say why this payment is being cancelled.");
  await changeMoney(async (client) => {
    const { rows } = await client.query(
      `UPDATE exhibitor_distributor_payments SET cancelled_at = now(), cancelled_by = $3, cancel_reason = $4
        WHERE id = $1 AND distributor_id = $2 AND cancelled_at IS NULL RETURNING amount, date::text AS date`,
      [String(body.paymentId ?? ""), distributorId, by, reason]
    );
    if (!rows[0]) throw new Problem("That payment doesn't exist, or is already cancelled.", 404);
    await logMoney(client, distributorId, `Cancelled the ${rows[0].amount} payment of ${rows[0].date}: ${reason}`, by);
  });
  return getDistributor(distributorId);
}
