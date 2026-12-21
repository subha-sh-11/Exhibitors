import crypto from "crypto";
import type { PoolClient } from "pg";
import { hashPassword } from "@/backend/access/passwords";
import { ADMIN_EMAIL } from "@/backend/access/session";
import { ensureTables, query } from "@/backend/core/db";
import { pool } from "@/backend/core/pool";
import { Problem } from "@/backend/core/problem";
import { MIN_PASSWORD, officeEmail } from "@/shared/sign-in";

// Managers and the theatres they enter shows for. How they sign in on the phone is in access/phone.ts.

const COLORS = ["#6366f1", "#0ea5e9", "#14b8a6", "#f59e0b", "#ec4899", "#8b5cf6", "#ef4444", "#10b981", "#b47e2f", "#0891b2"];
const USERNAME = /^[a-z0-9._-]{3,40}$/;
/** How long someone removed can be brought back. */
const UNDO_MS = 60 * 60 * 1000;

// Phones match on their last 10 digits, however they were typed.
export const phoneKey = (phone: unknown) =>
  String(phone ?? "")
    .replace(/\D/g, "")
    .slice(-10);
export const PHONE_KEY = "right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10)";

export type Manager = {
  id: string;
  name: string;
  phone: string;
  /** Set when they sign in with a password. Empty when they only use a code. */
  username: string;
  color: string;
  /** Switched off, they can't sign in. */
  active: boolean;
  theatreIds: string[];
  /** ISO time, or null if they haven't signed in to the app yet. */
  lastSignIn: string | null;
};
type Row = {
  id: string;
  name: string;
  phone: string | null;
  username: string;
  color: string | null;
  status: string | null;
  last_sign_in: Date | null;
  theatres: string[];
};

// Managers keep a deleted theatre, unlisted, so bringing it back gives it to them again.
const DELETED = "SELECT id::text FROM theatres WHERE removed_at IS NOT NULL";

export async function listManagers(): Promise<Manager[]> {
  const rows = await query<Row>(
    `SELECT r.id, r.name, r.phone, r.username, r.color, r.status, r.last_sign_in,
            ARRAY(SELECT theatre_id FROM manager_theatres WHERE manager_id = r.id AND theatre_id NOT IN (${DELETED})) AS theatres
       FROM managers r ORDER BY r.name`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone ?? "",
    username: r.username,
    color: r.color ?? COLORS[0],
    active: r.status === "approved",
    theatreIds: r.theatres,
    lastSignIn: r.last_sign_in?.toISOString() ?? null,
  }));
}

/** Runs work in one transaction, one change to managers at a time. */
async function change<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureTables();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(724013)");
    const out = await work(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Adds a manager, or changes one. A theatre can have any number of managers. */
export async function saveManager(id: string | null, body: Record<string, unknown>): Promise<Manager> {
  const before = id ? (await listManagers()).find((r) => r.id === id) : undefined;
  if (id && !before) throw new Problem("That manager doesn't exist.", 404);
  const name = String(body.name ?? before?.name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  if (!name) throw new Problem("Enter the manager's name.");
  const phone = String(body.phone ?? before?.phone ?? "")
    .trim()
    .slice(0, 30);
  const key = phoneKey(phone);
  const active = typeof body.active === "boolean" ? body.active : (before?.active ?? true);
  const username = String(body.username ?? before?.username ?? "")
    .trim()
    .toLowerCase();
  const password = String(body.password ?? "");
  if (username && !USERNAME.test(username)) throw new Problem("A username is 3 to 40 letters, numbers, dots or dashes, with no spaces.");
  if (password && !username) throw new Problem("Enter a username to go with the password.");
  if (username && !before?.username && !password) throw new Problem("Enter a password to go with the username.");
  if (password && password.length < MIN_PASSWORD) throw new Problem(`Use a password of at least ${MIN_PASSWORD} characters.`);
  // Without a username, the phone number is the only way in.
  if (active && !/^\d{10}$/.test(key) && (phone || !username)) throw new Problem("Enter a 10-digit mobile number, or a username and password.");
  // null keeps the password they have.
  const hash = !username ? "" : password ? hashPassword(password) : null;
  const theatreIds = Array.isArray(body.theatreIds) ? [...new Set(body.theatreIds.map(String))] : null;
  const status = active ? "approved" : "rejected";
  const managerId = id ?? "mgr-" + crypto.randomBytes(5).toString("hex");

  await change(async (client) => {
    const same = key ? await client.query(`SELECT name FROM managers WHERE ${PHONE_KEY} = $1 AND id <> $2`, [key, managerId]) : null;
    if (same?.rows[0]) throw new Problem(`${same.rows[0].name} already has this phone number.`, 409);
    if (username) {
      const taken = await client.query("SELECT name FROM managers WHERE username = $1 AND id <> $2", [username, managerId]);
      if (taken.rows[0]) throw new Problem(`${taken.rows[0].name} already has this username.`, 409);
      // Admins sign in on the phone too, in the same box.
      const email = officeEmail(username);
      const admin = await client.query("SELECT 1 FROM app_users WHERE lower(email) = $1", [email]);
      if (email === ADMIN_EMAIL.toLowerCase() || admin.rowCount) throw new Problem("An admin signs in with that username. Choose another.", 409);
    }
    if (id) {
      await client.query(
        `UPDATE managers SET name=$2, phone=$3, status=$4, username=$5, password_hash=COALESCE($6, password_hash),
                wrong_tries = CASE WHEN $6::text IS NULL THEN wrong_tries ELSE 0 END WHERE id=$1`,
        [managerId, name, phone, status, username, hash]
      );
    } else {
      await client.query(
        "INSERT INTO managers (id, name, email, phone, region, color, status, username, password_hash) VALUES ($1,$2,'',$3,'',$4,$5,$6,$7)",
        [managerId, name, phone, COLORS[crypto.randomInt(COLORS.length)], status, username, hash ?? ""]
      );
    }
    if (theatreIds) {
      const known = await client.query("SELECT id FROM theatres WHERE id::text = ANY($1) AND removed_at IS NULL", [theatreIds]);
      if (known.rowCount !== theatreIds.length) throw new Problem("One of those theatres doesn't exist any more. Refresh and try again.");
      await client.query(`DELETE FROM manager_theatres WHERE manager_id = $1 AND theatre_id NOT IN (${DELETED})`, [managerId]);
      await client.query("INSERT INTO manager_theatres (manager_id, theatre_id) SELECT $1, unnest($2::text[])", [managerId, theatreIds]);
    }
    // Switching a manager off signs their phone out, and so does a new password or losing theirs.
    if (!active || password || (before?.username && !username)) {
      await client.query("DELETE FROM exhibitor_sessions WHERE manager_id = $1", [managerId]);
    }
  });
  return (await listManagers()).find((r) => r.id === managerId)!;
}

/** Signs them out and takes them off. Their past shows stay, with their name on them. What was
 *  removed is kept for an hour, so restoreManager can undo it. */
export async function deleteManager(id: string) {
  await change(async (client) => {
    const { rows } = await client.query("SELECT to_jsonb(r) AS person FROM managers r WHERE id = $1", [id]);
    if (!rows[0]) throw new Problem("That manager doesn't exist.", 404);
    const theatres = await client.query("SELECT theatre_id AS id FROM manager_theatres WHERE manager_id = $1", [id]);
    const sessions = await client.query("SELECT COALESCE(jsonb_agg(to_jsonb(s)), '[]') AS list FROM exhibitor_sessions s WHERE manager_id = $1", [id]);
    await client.query("DELETE FROM removed_managers WHERE removed_at < $1", [new Date(Date.now() - UNDO_MS)]);
    await client.query(
      `INSERT INTO removed_managers (id, person, theatres, sessions) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET person = EXCLUDED.person, theatres = EXCLUDED.theatres, sessions = EXCLUDED.sessions, removed_at = now()`,
      [id, rows[0].person, theatres.rows.map((t) => t.id), JSON.stringify(sessions.rows[0].list)]
    );
    await client.query("DELETE FROM exhibitor_sessions WHERE manager_id = $1", [id]);
    await client.query("DELETE FROM manager_theatres WHERE manager_id = $1", [id]);
    await client.query("DELETE FROM managers WHERE id = $1", [id]);
  });
}

/** Brings back a manager removed in the last hour as they were: their theatres, and their phone still signed in. */
export async function restoreManager(id: string): Promise<Manager> {
  await change(async (client) => {
    const { rows } = await client.query<{ person: Record<string, string | null>; theatres: string[]; sessions: unknown[] }>(
      "DELETE FROM removed_managers WHERE id = $1 AND removed_at > $2 RETURNING person, theatres, sessions",
      [id, new Date(Date.now() - UNDO_MS)]
    );
    if (!rows[0]) throw new Problem("It's too late to bring this manager back. Add them again instead.", 404);
    const { person, theatres, sessions } = rows[0];
    // Someone may have been given their phone number or username since.
    const key = phoneKey(person.phone);
    const same = key ? await client.query(`SELECT name FROM managers WHERE ${PHONE_KEY} = $1`, [key]) : null;
    if (same?.rows[0]) throw new Problem(`${same.rows[0].name} has ${person.name}'s phone number now, so they can't be brought back.`, 409);
    const taken = person.username ? await client.query("SELECT name FROM managers WHERE username = $1", [person.username]) : null;
    if (taken?.rows[0]) throw new Problem(`${taken.rows[0].name} has ${person.name}'s username now, so they can't be brought back.`, 409);
    await client.query("INSERT INTO managers SELECT * FROM jsonb_populate_record(NULL::managers, $1)", [person]);
    // Theatres deleted since are left out.
    await client.query(
      "INSERT INTO manager_theatres (manager_id, theatre_id) SELECT $1, t FROM unnest($2::text[]) t WHERE t IN (SELECT id::text FROM theatres) ON CONFLICT DO NOTHING",
      [id, theatres]
    );
    await client.query(
      "INSERT INTO exhibitor_sessions SELECT * FROM jsonb_populate_recordset(NULL::exhibitor_sessions, $1) WHERE expires_at > now() ON CONFLICT DO NOTHING",
      [JSON.stringify(sessions)]
    );
  });
  return (await listManagers()).find((r) => r.id === id)!;
}
