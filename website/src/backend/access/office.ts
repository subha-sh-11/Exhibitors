import { cookies } from "next/headers";
import { query } from "@/backend/core/db";
import { ADMIN_EMAIL, isAdminToken, SESSION_COOKIE, sessionEmail, sessionStart, USER_SESSION_COOKIE } from "./session";

export type Who = { email: string; name: string };

/**
 * The admin signed in to the website, or null. Read on every request, so an admin who is removed
 * is out straight away, not when their cookie runs out.
 */
export async function signedIn(): Promise<Who | null> {
  const jar = await cookies();
  if (isAdminToken(jar.get(SESSION_COOKIE)?.value)) return { email: ADMIN_EMAIL, name: "" };
  const token = jar.get(USER_SESSION_COOKIE)?.value;
  const email = sessionEmail(token);
  if (!email) return null;
  const [user] = await query<{ email: string; name: string | null; since: string }>(
    "SELECT email, name, GREATEST(created_at, password_at) AS since FROM app_users WHERE lower(email) = lower($1) AND office_role = 'admin'",
    [email]
  );
  // A new password ends every sign-in made with the old one.
  if (!user || sessionStart(token) < Number(user.since)) return null;
  return { email: user.email, name: user.name ?? "" };
}
