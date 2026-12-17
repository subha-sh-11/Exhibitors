import crypto from "crypto";
import { hashPassword } from "@/backend/access/passwords";
import { ADMIN_EMAIL } from "@/backend/access/session";
import { query } from "@/backend/core/db";
import { Problem } from "@/backend/core/problem";
import { OFFICE_ROLES, officeRole, type OfficeRole } from "@/shared/roles";
import { MIN_PASSWORD } from "@/shared/sign-in";

// People who sign in to the website, and who the representatives call.

export type Person = {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: OfficeRole;
  /** ISO time, or null if they haven't signed in yet. */
  lastSignIn: string | null;
};
type Row = { id: string; email: string; name: string | null; phone: string; office_role: string | null; last_sign_in: Date | null };

const COLUMNS = "id, email, name, phone, office_role, last_sign_in";
const personOf = (r: Row): Person => ({
  id: r.id,
  email: r.email,
  name: r.name ?? "",
  phone: r.phone,
  role: officeRole(r.office_role),
  lastSignIn: r.last_sign_in?.toISOString() ?? null,
});
const text = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const listPeople = async (): Promise<Person[]> =>
  (await query<Row>(`SELECT ${COLUMNS} FROM app_users ORDER BY lower(COALESCE(NULLIF(name, ''), email))`)).map(personOf);

function readRole(v: unknown): OfficeRole {
  const role = OFFICE_ROLES.find((r) => r === v);
  if (!role) throw new Problem("Choose what they can do.");
  return role;
}
function readPassword(v: unknown): string {
  const password = String(v ?? "");
  if (password.length < MIN_PASSWORD) throw new Problem(`Use a password of at least ${MIN_PASSWORD} characters.`);
  return hashPassword(password);
}

export async function addPerson(body: Record<string, unknown>): Promise<Person> {
  const email = text(body.email, 120).toLowerCase();
  if (!/^[^\s@|]+@[^\s@|]+$/.test(email)) throw new Problem("Enter the email they'll sign in with.");
  if (email === ADMIN_EMAIL.toLowerCase()) throw new Problem("That's the owner's own sign-in. Choose another.", 409);
  const role = readRole(body.role ?? "viewer");
  const password = readPassword(body.password);
  const [row] = await query<Row>(
    `INSERT INTO app_users (id, email, name, phone, office_role, password_hash, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT DO NOTHING RETURNING ${COLUMNS}`,
    ["u-" + crypto.randomBytes(5).toString("hex"), email, text(body.name, 80), text(body.phone, 30), role, password, Date.now()]
  );
  if (!row) throw new Problem("Someone already signs in with that.", 409);
  return personOf(row);
}

/** Changes a person's name, phone, role or password. A new password signs them out everywhere. */
export async function changePerson(body: Record<string, unknown>, by: string): Promise<Person> {
  const id = String(body.id ?? "");
  const before = (await listPeople()).find((p) => p.id === id);
  if (!before) throw new Problem("That person doesn't exist any more.", 404);
  const role = body.role === undefined ? before.role : readRole(body.role);
  if (role !== before.role && before.email.toLowerCase() === by.toLowerCase()) throw new Problem("You can't change your own role.", 409);
  const password = body.password === undefined ? null : readPassword(body.password);
  const [row] = await query<Row>(
    `UPDATE app_users SET name = $2, phone = $3, office_role = $4, password_hash = COALESCE($5, password_hash),
            password_at = CASE WHEN $5::text IS NULL THEN password_at ELSE $6 END
      WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, text(body.name ?? before.name, 80), text(body.phone ?? before.phone, 30), role, password, Date.now()]
  );
  if (!row) throw new Problem("That person doesn't exist any more.", 404);
  return personOf(row);
}

export async function removePerson(id: string, by: string) {
  const [own] = await query("SELECT 1 FROM app_users WHERE id = $1 AND lower(email) = lower($2)", [id, by]);
  if (own) throw new Problem("You can't remove yourself.", 409);
  await query("DELETE FROM app_users WHERE id = $1", [id]);
}

// ---- Who the representatives call ----

export type Contact = { name: string; phone: string };

/** The person at the office whose number is in every representative's app, or null if none is set. */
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
