import { cookies } from "next/headers";
import { ADMIN_EMAIL, isAdminToken, SESSION_COOKIE, sessionEmail, USER_SESSION_COOKIE } from "./auth";
import { pool } from "./db";

/** Who is signed in to the website. Users can look at income; only the admin changes anything. */
export async function signedIn(): Promise<{ email: string; admin: boolean } | null> {
  const jar = await cookies();
  if (isAdminToken(jar.get(SESSION_COOKIE)?.value)) return { email: ADMIN_EMAIL, admin: true };
  const email = sessionEmail(jar.get(USER_SESSION_COOKIE)?.value);
  if (!email) return null;
  // A deleted user loses access straight away, not when their cookie runs out.
  const { rowCount } = await pool.query("SELECT 1 FROM app_users WHERE lower(email) = lower($1)", [email]);
  return rowCount ? { email, admin: false } : null;
}
