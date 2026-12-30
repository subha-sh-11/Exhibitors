import crypto from "crypto";
import { query } from "@/backend/core/db";
import { Problem } from "@/backend/core/problem";
import { PHONE_KEY, phoneKey } from "@/backend/managers";
import type { Role } from "@/shared/roles";
import { recordLogin } from "./login-history";
import { verifyPassword } from "./passwords";
import { OWNER_KEY } from "./session";
import { checkSignIn, MAX_TRIES, TRIES_WINDOW_MS } from "./sign-in";

// Signing in on the phone app. A manager uses their mobile number and a code, or a username and password.
// An admin uses the same username and password as on the website.

const CODE_MS = 5 * 60 * 1000;
const CODE_WINDOW_MS = 10 * 60 * 1000;
const CODES_PER_WINDOW = 3;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Who is signed in on the phone app. managerId is null for an admin, who reaches every theatre. */
export type PhoneUser = { id: string; managerId: string | null; name: string; phone: string; role: Role };

type ManagerRow = { id: string; name: string; phone: string | null };

async function managerByPhone(key: string): Promise<ManagerRow> {
  const rows = await query<ManagerRow>(`SELECT id, name, phone FROM managers WHERE ${PHONE_KEY} = $1 AND status = 'approved'`, [key]);
  if (!rows.length) throw new Problem("This number isn't registered. Ask the admin to add you as a manager.");
  if (rows.length > 1) throw new Problem("This number is set for more than one person. Ask the admin to fix it.");
  return rows[0];
}
const codeHash = (key: string, code: string) => sha256(`${key}:${code}:${process.env.AUTH_SECRET ?? ""}`);

export async function requestCode(body: Record<string, unknown>) {
  const key = phoneKey(body.phone);
  if (!/^\d{10}$/.test(key)) throw new Problem("Enter a 10-digit phone number.");
  const manager = await managerByPhone(key);
  const [{ n }] = await query<{ n: string }>(
    "SELECT COUNT(*) AS n FROM exhibitor_login_codes WHERE phone_key = $1 AND created_at > $2",
    [key, new Date(Date.now() - CODE_WINDOW_MS)]
  );
  if (Number(n) >= CODES_PER_WINDOW) throw new Problem("Too many codes asked for. Wait 10 minutes and try again.", 429);
  // No SMS provider is connected. While testing, the code is shown in the app instead.
  if (process.env.APP_DEV_CODES !== "true") throw new Problem("Sign-in codes can't be sent yet because SMS isn't set up. Use a password.", 503);
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await query("INSERT INTO exhibitor_login_codes (phone_key, code_hash, expires_at) VALUES ($1,$2,$3)", [
    key,
    codeHash(key, code),
    new Date(Date.now() + CODE_MS),
  ]);
  console.log(`[phone sign-in] Test code for ${manager.name}: ${code}`);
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
  const manager = await managerByPhone(key);
  const used = await query("UPDATE exhibitor_login_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [latest.id]);
  if (!used.length) throw new Problem("That code has been used. Ask for a new one.");
  return startSession({ managerId: manager.id });
}

/** Signs in an admin, or a manager who has a username and password. */
export async function signInWithPassword(req: Request, body: Record<string, unknown>) {
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  if (!username || !password) throw new Problem("Enter your username and password.");
  const admin = await checkSignIn(username, password);
  if (admin) {
    await recordLogin(req, admin.email);
    return startSession({ adminEmail: admin.email, owner: admin.owner });
  }
  return startSession({ managerId: await checkManager(username.toLowerCase(), password) });
}

/** Whether this is a manager's sign-in, typed on the website by mistake. */
export const isManagerSignIn = (username: string, password: string) =>
  checkManager(username.trim().toLowerCase(), password).then(
    () => true,
    (e) => {
      if (e instanceof Problem) return false;
      throw e;
    }
  );

/** The manager's id, or a Problem. Too many wrong tries make them wait. */
async function checkManager(username: string, password: string): Promise<string> {
  if (!username || !password) throw new Problem("Enter your username and password.");
  // Counting the try first, as for codes, so guesses sent at the same time can't get past the limit.
  const [manager] = await query<{ id: string; password_hash: string | null; wrong_tries: number }>(
    `UPDATE managers SET wrong_tries = CASE WHEN wrong_at > $2 THEN wrong_tries + 1 ELSE 1 END,
            wrong_at = CASE WHEN wrong_at > $2 AND wrong_tries >= $3 THEN wrong_at ELSE now() END
      WHERE username = $1 AND status = 'approved' RETURNING id, password_hash, wrong_tries`,
    [username, new Date(Date.now() - TRIES_WINDOW_MS), MAX_TRIES]
  );
  if (manager && manager.wrong_tries > MAX_TRIES) throw new Problem("Too many wrong tries. Wait 10 minutes and try again.", 429);
  if (!manager || !verifyPassword(password, manager.password_hash)) throw new Problem("That username or password isn't right.");
  await query("UPDATE managers SET wrong_tries = 0, wrong_at = NULL WHERE id = $1", [manager.id]);
  return manager.id;
}

async function startSession(who: { managerId: string } | { adminEmail: string; owner: boolean }) {
  const token = crypto.randomBytes(32).toString("base64url");
  const managerId = "managerId" in who ? who.managerId : null;
  const admin = "adminEmail" in who ? who : null;
  await query("INSERT INTO exhibitor_sessions (token_hash, manager_id, admin_email, owner_key, expires_at) VALUES ($1,$2,$3,$4,$5)", [
    sha256(token),
    managerId,
    admin?.adminEmail ?? null,
    admin?.owner ? OWNER_KEY : null,
    new Date(Date.now() + SESSION_MS),
  ]);
  if (managerId) await query("UPDATE managers SET last_sign_in = now() WHERE id = $1", [managerId]);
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

/** The admin or manager whose phone sent this request. Someone removed or switched off is out from their next tap. */
export async function phoneUser(req: Request): Promise<PhoneUser> {
  const token = bearer(req);
  const [s] = token
    ? await query<{
        manager_id: string | null;
        admin_email: string | null;
        owner_key: string | null;
        manager_name: string | null;
        manager_phone: string | null;
        admin_name: string | null;
        admin_phone: string | null;
        admin_ok: boolean | null;
      }>(
        `SELECT s.manager_id, s.admin_email, s.owner_key, r.name AS manager_name, r.phone AS manager_phone, a.name AS admin_name, a.phone AS admin_phone,
                -- A new password ends every sign-in made with the old one.
                EXTRACT(EPOCH FROM s.created_at) * 1000 >= GREATEST(a.created_at, a.password_at) AS admin_ok
           FROM exhibitor_sessions s
           LEFT JOIN managers r ON r.id = s.manager_id AND r.status = 'approved'
           LEFT JOIN app_users a ON lower(a.email) = lower(s.admin_email) AND a.office_role = 'admin'
          WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [sha256(token)]
      )
    : [];
  if (s?.manager_id && s.manager_name !== null) {
    return { id: s.manager_id, managerId: s.manager_id, name: s.manager_name, phone: s.manager_phone ?? "", role: "manager" };
  }
  if (s?.admin_email && (s.owner_key ? s.owner_key === OWNER_KEY : s.admin_ok)) {
    return { id: s.admin_email, managerId: null, name: s.admin_name || "Admin", phone: s.admin_phone ?? "", role: "admin" };
  }
  throw new Problem("Sign in again.", 401);
}
