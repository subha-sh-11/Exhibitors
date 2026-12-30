import crypto from "crypto";
import { hashPassword } from "@/backend/access/passwords";
import { ADMIN_EMAIL } from "@/backend/access/session";
import { query } from "@/backend/core/db";
import { Problem } from "@/backend/core/problem";
import { MIN_PASSWORD } from "@/shared/sign-in";

// Admins besides the owner, and the number managers call for help.

export type Admin = {
  id: string;
  email: string;
  name: string;
  phone: string;
  /** ISO time, or null if they haven't signed in yet. */
  lastSignIn: string | null;
};
type Row = { id: string; email: string; name: string | null; phone: string; last_sign_in: Date | null };

const COLUMNS = "id, email, name, phone, last_sign_in";
const adminOf = (r: Row): Admin => ({
  id: r.id,
  email: r.email,
  name: r.name ?? "",
  phone: r.phone,
  lastSignIn: r.last_sign_in?.toISOString() ?? null,
});
const text = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const listAdmins = async (): Promise<Admin[]> =>
  (await query<Row>(`SELECT ${COLUMNS} FROM app_users WHERE office_role = 'admin' ORDER BY lower(COALESCE(NULLIF(name, ''), email))`)).map(adminOf);

function readPassword(v: unknown): string {
  const password = String(v ?? "");
  if (password.length < MIN_PASSWORD) throw new Problem(`Use a password of at least ${MIN_PASSWORD} characters.`);
  return hashPassword(password);
}

export async function addAdmin(body: Record<string, unknown>): Promise<Admin> {
  const email = text(body.email, 120).toLowerCase();
  if (!/^[^\s@|]+@[^\s@|]+$/.test(email)) throw new Problem("Enter the email they'll sign in with.");
  if (email === ADMIN_EMAIL.toLowerCase()) throw new Problem("That's the owner's own sign-in. Choose another.", 409);
  const password = readPassword(body.password);
  const [row] = await query<Row>(
    `INSERT INTO app_users (id, email, name, phone, office_role, password_hash, created_at) VALUES ($1,$2,$3,$4,'admin',$5,$6)
     ON CONFLICT DO NOTHING RETURNING ${COLUMNS}`,
    ["u-" + crypto.randomBytes(5).toString("hex"), email, text(body.name, 80), text(body.phone, 30), password, Date.now()]
  );
  if (!row) throw new Problem("Someone already signs in with that.", 409);
  return adminOf(row);
}

/** Changes an admin's name, phone or password. A new password signs them out everywhere. */
export async function changeAdmin(body: Record<string, unknown>): Promise<Admin> {
  const id = String(body.id ?? "");
  const before = (await listAdmins()).find((p) => p.id === id);
  if (!before) throw new Problem("That person doesn't exist any more.", 404);
  const password = body.password === undefined ? null : readPassword(body.password);
  const [row] = await query<Row>(
    `UPDATE app_users SET name = $2, phone = $3, password_hash = COALESCE($4, password_hash),
            password_at = CASE WHEN $4::text IS NULL THEN password_at ELSE $5 END,
            wrong_tries = CASE WHEN $4::text IS NULL THEN wrong_tries ELSE 0 END
      WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, text(body.name ?? before.name, 80), text(body.phone ?? before.phone, 30), password, Date.now()]
  );
  if (!row) throw new Problem("That person doesn't exist any more.", 404);
  return adminOf(row);
}

export async function removeAdmin(id: string, by: string) {
  const [own] = await query("SELECT 1 FROM app_users WHERE id = $1 AND lower(email) = lower($2)", [id, by]);
  if (own) throw new Problem("You can't remove yourself.", 409);
  await query("DELETE FROM app_users WHERE id = $1", [id]);
}

// ---- Who the managers call ----

export type Contact = { name: string; phone: string };

/** The person whose number is in every manager's app, or null if none is set. */
export async function officeContact(): Promise<Contact | null> {
  const [row] = await query<{ value: Contact }>("SELECT value FROM exhibitor_settings WHERE key = 'office_contact'");
  return row?.value.phone ? { name: row.value.name, phone: row.value.phone } : null;
}

export async function saveContact(body: Record<string, unknown>): Promise<Contact | null> {
  const contact = { name: text(body.name, 80), phone: text(body.phone, 30) };
  if (contact.phone.replace(/\D/g, "").length < 10) throw new Problem("Enter a phone number they can call, with at least 10 digits.");
  await query(
    `INSERT INTO exhibitor_settings (key, value) VALUES ('office_contact', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify(contact)]
  );
  return contact;
}
