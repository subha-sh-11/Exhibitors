import crypto from "crypto";

// The password and the signing key have no default: this code may be public, so a
// default would let anyone in. Until both are set, nobody can sign in.
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@svf.in";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SECRET = process.env.AUTH_SECRET || "";
export const signInReady = !!ADMIN_PASSWORD && !!SECRET;

export const SESSION_COOKIE = "svf_session"; // the owner, whose sign-in is in .env.local
export const USER_SESSION_COOKIE = "user_session"; // any other admin, in the database
const MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 days

/** Changes with the owner's password, so a new one signs their phones out. */
export const OWNER_KEY = signInReady ? crypto.createHmac("sha256", SECRET).update(ADMIN_PASSWORD).digest("base64url") : "";

export function checkCredentials(email: string, password: string): boolean {
  return (
    signInReady &&
    email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    password === ADMIN_PASSWORD
  );
}

export function signSession(email: string): string {
  const exp = Date.now() + MAX_AGE_SEC * 1000;
  const payload = `${email}|${exp}`;
  const sig = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

export function verifySession(token: string | undefined | null): boolean {
  if (!token || !signInReady) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  const payload = Buffer.from(body, "base64url").toString();
  const expected = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  if (
    expected.length !== sig.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  ) {
    return false;
  }
  const exp = Number(payload.split("|")[1]);
  return Number.isFinite(exp) && exp > Date.now();
}

export const SESSION_MAX_AGE = MAX_AGE_SEC;

/** Extract the email from a valid session token (null if invalid/expired). */
export function sessionEmail(token: string | undefined | null): string | null {
  if (!verifySession(token)) return null;
  try {
    const body = token!.split(".")[0];
    const payload = Buffer.from(body, "base64url").toString();
    return payload.split("|")[0] || null;
  } catch {
    return null;
  }
}

/** When a valid token was signed, in milliseconds. */
export const sessionStart = (token: string | undefined | null): number =>
  verifySession(token) ? Number(Buffer.from(token!.split(".")[0], "base64url").toString().split("|")[1]) - MAX_AGE_SEC * 1000 : 0;

/** Whether a token is the owner's own. Other admins' tokens are signed the same way, so
 *  a valid signature alone isn't enough: the email has to be the owner's too. */
export function isAdminToken(token: string | undefined | null): boolean {
  return sessionEmail(token)?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
