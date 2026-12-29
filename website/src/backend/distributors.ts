import crypto from "crypto";
import type { PoolClient } from "pg";
import { changeMoney, query } from "@/backend/core/db";
import { words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";

// Distributors: who supplies the movies. Only their details are kept for now.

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
  /** Releases across India, which some sharing rules ask about. */
  national: boolean;
  /** Switched off: still listed, shown as not in use. */
  active: boolean;
  /** Deleted: out of the lists, and can be brought back. */
  removed: boolean;
};

const FIELDS = "id, name, contact, phone, email, area, gstin, pan, note, active";
const COLUMNS = `${FIELDS}, is_national AS national, removed_at IS NOT NULL AS removed`;

export async function listDistributors(): Promise<Distributor[]> {
  return query<Distributor>(`SELECT ${COLUMNS} FROM exhibitor_distributors WHERE removed_at IS NULL ORDER BY active DESC, lower(name)`);
}

async function findDistributor(id: string): Promise<Distributor> {
  const [row] = await query<Distributor>(`SELECT ${COLUMNS} FROM exhibitor_distributors WHERE id = $1`, [id]);
  if (!row) throw new Problem("That distributor doesn't exist.", 404);
  return row;
}

export async function getDistributor(id: string) {
  const [distributor, log] = await Promise.all([
    findDistributor(id),
    query<{ id: string; what: string; who: string; at: Date }>(
      `SELECT l.id::text AS id, l.what, l.who, l.at FROM exhibitor_money_log l WHERE l.distributor_id = $1 ORDER BY l.id DESC LIMIT 100`,
      [id]
    ),
  ]);
  return { distributor, log: log.map((l) => ({ ...l, at: l.at.toISOString() })) };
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
  const national = typeof body.national === "boolean" ? body.national : (before?.national ?? false);
  const key = id ?? "dist-" + crypto.randomBytes(5).toString("hex");
  const values = [
    key, name, pick("contact", 80), pick("phone", 30), pick("email", 120), pick("area", 80), gstin, pan, pick("note", 500), active, national,
  ];
  await changeMoney(async (client) => {
    await checkName(client, name, key);
    await client.query(
      id
        ? `UPDATE exhibitor_distributors SET name=$2, contact=$3, phone=$4, email=$5, area=$6, gstin=$7, pan=$8, note=$9, active=$10, is_national=$11 WHERE id=$1`
        : `INSERT INTO exhibitor_distributors (${FIELDS}, is_national) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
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

/** Adds a line to a distributor's list of changes. */
const logChange = (client: PoolClient, distributorId: string, what: string, who: string) =>
  client.query("INSERT INTO exhibitor_money_log (distributor_id, what, who) VALUES ($1,$2,$3)", [distributorId, what, who]);

/** Takes a distributor out of the lists, or brings them back. */
export async function setDistributorDeleted(id: string, deleted: boolean, by: string) {
  const d = await findDistributor(id);
  if (d.removed === deleted) return;
  await changeMoney(async (client) => {
    if (!deleted) await checkName(client, d.name, id);
    await client.query(`UPDATE exhibitor_distributors SET removed_at = ${deleted ? "now()" : "NULL"} WHERE id = $1`, [id]);
    await logChange(client, id, deleted ? "Deleted the distributor" : "Brought the distributor back", by);
  });
}
