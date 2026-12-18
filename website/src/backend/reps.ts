import crypto from "crypto";
import { hashPassword, verifyPassword } from "@/backend/access/passwords";
import { ensureTables, query } from "@/backend/core/db";
import { pool } from "@/backend/core/pool";
import { Problem } from "@/backend/core/problem";
import { MIN_PASSWORD } from "@/shared/sign-in";

// Representatives, the theatres they cover, and signing in on the phone app.

const COLORS = ["#6366f1", "#0ea5e9", "#14b8a6", "#f59e0b", "#ec4899", "#8b5cf6", "#ef4444", "#10b981", "#b47e2f", "#0891b2"];
const CODE_MS = 5 * 60 * 1000;
const CODE_WINDOW_MS = 10 * 60 * 1000;
const CODES_PER_WINDOW = 3;
const MAX_TRIES = 5;
const USERNAME = /^[a-z0-9._-]{3,40}$/;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
// Phones match on their last 10 digits, however they were typed.
const phoneKey = (phone: unknown) =>
  String(phone ?? "")
    .replace(/\D/g, "")
    .slice(-10);
const PHONE_KEY = "right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10)";

/** Who is signed in on the phone app. */
export type RepInfo = { id: string; name: string; phone: string };

export type Rep = {
  id: string;
  name: string;
  phone: string;
  /** Set when they sign in with a password. Empty when they only use a code. */
  username: string;
  region: string;
  color: string;
  /** Switched off, they can't sign in. */
  active: boolean;
  theatreIds: string[];
  /** ISO time, or null if they haven't signed in to the app yet. */
  lastSignIn: string | null;
};
type RepRow = {
  id: string;
  name: string;
  phone: string | null;
  username: string;
  region: string | null;
  color: string | null;
  status: string | null;
  last_sign_in: Date | null;
  theatres: string[];
};

export async function listReps(): Promise<Rep[]> {
  const rows = await query<RepRow>(
    `SELECT r.id, r.name, r.phone, r.username, r.region, r.color, r.status, r.last_sign_in,
            COALESCE(ARRAY_AGG(a.theatre_id::text) FILTER (WHERE a.theatre_id IS NOT NULL), '{}') AS theatres
       FROM reps r LEFT JOIN assignments a ON a.rep_id = r.id
      GROUP BY r.id, r.name, r.phone, r.username, r.region, r.color, r.status, r.last_sign_in ORDER BY r.name`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone ?? "",
    username: r.username,
    region: r.region ?? "",
    color: r.color ?? COLORS[0],
    active: r.status === "approved",
    theatreIds: r.theatres,
    lastSignIn: r.last_sign_in?.toISOString() ?? null,
  }));
}

/** Adds a representative, or changes one. A theatre has one representative, so giving it to another moves it. */
export async function saveRep(id: string | null, body: Record<string, unknown>): Promise<Rep> {
  const before = id ? (await listReps()).find((r) => r.id === id) : undefined;
  if (id && !before) throw new Problem("That representative doesn't exist.", 404);
  const name = String(body.name ?? before?.name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  if (!name) throw new Problem("Enter the representative's name.");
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
  if (active && !/^\d{10}$/.test(key) && (phone || !username)) throw new Problem("Enter a 10-digit phone number. They sign in with it.");
  // null keeps the password they have.
  const hash = !username ? "" : password ? hashPassword(password) : null;
  const region = String(body.region ?? before?.region ?? "")
    .trim()
    .slice(0, 80);
  const theatreIds = Array.isArray(body.theatreIds) ? [...new Set(body.theatreIds.map(String))] : null;
  const status = active ? "approved" : "rejected";

  await ensureTables();
  const client = await pool.connect();
  const repId = id ?? "rep-" + crypto.randomBytes(5).toString("hex");
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(724013)");
    const same = key ? await client.query(`SELECT name FROM reps WHERE ${PHONE_KEY} = $1 AND id <> $2`, [key, repId]) : null;
    if (same?.rows[0]) throw new Problem(`${same.rows[0].name} already has this phone number.`, 409);
    const taken = username ? await client.query("SELECT name FROM reps WHERE username = $1 AND id <> $2", [username, repId]) : null;
    if (taken?.rows[0]) throw new Problem(`${taken.rows[0].name} already has this username.`, 409);
    if (id) {
      await client.query(
        `UPDATE reps SET name=$2, phone=$3, region=$4, status=$5, username=$6, password_hash=COALESCE($7, password_hash),
                wrong_tries = CASE WHEN $7::text IS NULL THEN wrong_tries ELSE 0 END WHERE id=$1`,
        [repId, name, phone, region, status, username, hash]
      );
    } else {
      await client.query(
        "INSERT INTO reps (id, name, email, phone, region, color, status, username, password_hash) VALUES ($1,$2,'',$3,$4,$5,$6,$7,$8)",
        [repId, name, phone, region, COLORS[crypto.randomInt(COLORS.length)], status, username, hash ?? ""]
      );
    }
    if (theatreIds) {
      const known = await client.query("SELECT id FROM theatres WHERE id::text = ANY($1)", [theatreIds]);
      if (known.rowCount !== theatreIds.length) {
        throw new Problem("One of those theatres doesn't exist any more. Refresh and try again.");
      }
      await client.query("DELETE FROM assignments WHERE rep_id = $1 OR theatre_id::text = ANY($2)", [repId, theatreIds]);
      for (const t of theatreIds) await client.query("INSERT INTO assignments (theatre_id, rep_id) VALUES ($1,$2)", [t, repId]);
    }
    // Switching a representative off signs their phone out, and so does a new password.
    if (!active || password) await client.query("DELETE FROM exhibitor_sessions WHERE rep_id = $1", [repId]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  return (await listReps()).find((r) => r.id === repId)!;
}

/** Gives one theatre to a representative, or to nobody. */
export async function assignTheatre(theatreId: string, repId: string | null) {
  if (repId && !(await query("SELECT 1 FROM reps WHERE id = $1", [repId])).length) {
    throw new Problem("That representative doesn't exist.", 404);
  }
  await query("DELETE FROM assignments WHERE theatre_id::text = $1", [theatreId]);
  if (repId) await query("INSERT INTO assignments (theatre_id, rep_id) VALUES ($1,$2)", [theatreId, repId]);
}

/** Their past shows stay, with their name on them. */
export async function deleteRep(id: string) {
  await query("DELETE FROM exhibitor_sessions WHERE rep_id = $1", [id]);
  await query("DELETE FROM assignments WHERE rep_id = $1", [id]);
  await query("DELETE FROM reps WHERE id = $1", [id]);
}

// ---- Phone sign-in ----

async function repByPhone(key: string): Promise<RepInfo> {
  const rows = await query<RepInfo>(`SELECT id, name, phone FROM reps WHERE ${PHONE_KEY} = $1 AND status = 'approved'`, [key]);
  if (!rows.length) throw new Problem("This number isn't registered. Ask the office to add it under Team.");
  if (rows.length > 1) throw new Problem("This number is set for more than one person. Ask the office to fix it.");
  return rows[0];
}
const codeHash = (key: string, code: string) => sha256(`${key}:${code}:${process.env.AUTH_SECRET ?? ""}`);

export async function requestCode(body: Record<string, unknown>) {
  const key = phoneKey(body.phone);
  if (!/^\d{10}$/.test(key)) throw new Problem("Enter a 10-digit phone number.");
  const rep = await repByPhone(key);
  const [{ n }] = await query<{ n: string }>(
    "SELECT COUNT(*) AS n FROM exhibitor_login_codes WHERE phone_key = $1 AND created_at > $2",
    [key, new Date(Date.now() - CODE_WINDOW_MS)]
  );
  if (Number(n) >= CODES_PER_WINDOW) throw new Problem("Too many codes asked for. Wait 10 minutes and try again.", 429);
  // No SMS provider is connected. While testing, the code is shown in the app instead.
  if (process.env.REP_DEV_CODES !== "true") throw new Problem("Sign-in codes can't be sent yet because SMS isn't set up.", 503);
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await query("INSERT INTO exhibitor_login_codes (phone_key, code_hash, expires_at) VALUES ($1,$2,$3)", [
    key,
    codeHash(key, code),
    new Date(Date.now() + CODE_MS),
  ]);
  console.log(`[rep sign-in] Test code for ${rep.name}: ${code}`);
  return { ok: true, devCode: code };
}

export async function verifyCode(body: Record<string, unknown>) {
  const key = phoneKey(body.phone);
  const code = String(body.code ?? "").trim();
  if (!/^\d{6}$/.test(code)) throw new Problem("Enter the 6-digit code.");
  // Counting the try first means guesses sent at the same time can't get past the limit.
  const [latest] = await query<{ id: string; code_hash: string; attempts: number }>(
    `UPDATE exhibitor_login_codes SET attempts = attempts + 1
      WHERE id = (SELECT id FROM exhibitor_login_codes WHERE phone_key = $1 AND used_at IS NULL AND expires_at > now()
                   ORDER BY created_at DESC, id DESC LIMIT 1)
      RETURNING id, code_hash, attempts`,
    [key]
  );
  if (!latest) throw new Problem("That code has expired. Ask for a new one.");
  if (latest.attempts > MAX_TRIES) throw new Problem("Too many wrong tries. Ask for a new code.");
  if (!crypto.timingSafeEqual(Buffer.from(latest.code_hash), Buffer.from(codeHash(key, code)))) {
    throw new Problem("That code isn't right. Check it and try again.");
  }
  const rep = await repByPhone(key);
  const used = await query("UPDATE exhibitor_login_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [latest.id]);
  if (!used.length) throw new Problem("That code has been used. Ask for a new one.");
  return startSession(rep.id);
}

/** Signs in with the username and password the office gave them. */
export const signInWithPassword = async (body: Record<string, unknown>) =>
  startSession(await checkPassword(String(body.username ?? "").trim().toLowerCase(), String(body.password ?? "")));

/** Whether this is a representative's sign-in, typed on the office website by mistake. */
export const isRepSignIn = (username: string, password: string) =>
  checkPassword(username.trim().toLowerCase(), password).then(
    () => true,
    (e) => {
      if (e instanceof Problem) return false;
      throw e;
    }
  );

/** The representative's id, or a Problem. Too many wrong tries make them wait. */
async function checkPassword(username: string, password: string): Promise<string> {
  if (!username || !password) throw new Problem("Enter your username and password.");
  // Counting the try first, as for codes, so guesses sent at the same time can't get past the limit.
  const [rep] = await query<{ id: string; password_hash: string | null; wrong_tries: number }>(
    `UPDATE reps SET wrong_tries = CASE WHEN wrong_at > $2 THEN wrong_tries + 1 ELSE 1 END,
            wrong_at = CASE WHEN wrong_at > $2 AND wrong_tries >= $3 THEN wrong_at ELSE now() END
      WHERE username = $1 AND status = 'approved' RETURNING id, password_hash, wrong_tries`,
    [username, new Date(Date.now() - CODE_WINDOW_MS), MAX_TRIES]
  );
  if (rep && rep.wrong_tries > MAX_TRIES) throw new Problem("Too many wrong tries. Wait 10 minutes and try again.", 429);
  if (!rep || !verifyPassword(password, rep.password_hash)) throw new Problem("That username or password isn't right.");
  await query("UPDATE reps SET wrong_tries = 0, wrong_at = NULL WHERE id = $1", [rep.id]);
  return rep.id;
}

async function startSession(repId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  await query("INSERT INTO exhibitor_sessions (token_hash, rep_id, expires_at) VALUES ($1,$2,$3)", [
    sha256(token),
    repId,
    new Date(Date.now() + SESSION_MS),
  ]);
  await query("UPDATE reps SET last_sign_in = now() WHERE id = $1", [repId]);
  return { token };
}

const bearer = (req: Request) => {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
};

export async function signOut(req: Request) {
  const token = bearer(req);
  if (token) await query("DELETE FROM exhibitor_sessions WHERE token_hash = $1", [sha256(token)]);
  return { ok: true };
}

/** The representative whose phone sent this request. */
export async function repFrom(req: Request): Promise<RepInfo> {
  const token = bearer(req);
  const [rep] = token
    ? await query<RepInfo>(
        `SELECT r.id, r.name, r.phone FROM exhibitor_sessions s JOIN reps r ON r.id = s.rep_id
          WHERE s.token_hash = $1 AND s.expires_at > now() AND r.status = 'approved'`,
        [sha256(token)]
      )
    : [];
  if (!rep) throw new Problem("Sign in again.", 401);
  return rep;
}
