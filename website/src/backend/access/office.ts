import { cookies } from "next/headers";
import { query } from "@/backend/core/db";
import { officeRole, type OfficeRole } from "@/shared/roles";
import { ADMIN_EMAIL, isAdminToken, SESSION_COOKIE, sessionEmail, sessionStart, USER_SESSION_COOKIE } from "./session";

export type Who = { email: string; name: string; role: OfficeRole };

/**
 * Who is signed in to the website. The role is read on every request, so a person who is
 * removed or given another role feels it straight away, not when their cookie runs out.
 */
export async function signedIn(): Promise<Who | null> {
  const jar = await cookies();
  if (isAdminToken(jar.get(SESSION_COOKIE)?.value)) return { email: ADMIN_EMAIL, name: "", role: "admin" };
  const token = jar.get(USER_SESSION_COOKIE)?.value;
  const email = sessionEmail(token);
  if (!email) return null;
  const [user] = await query<{ email: string; name: string | null; office_role: string | null; since: string }>(
    "SELECT email, name, office_role, GREATEST(created_at, password_at) AS since FROM app_users WHERE lower(email) = lower($1)",
    [email]
  );
  // A new password ends every sign-in made with the old one.
  if (!user || sessionStart(token) < Number(user.since)) return null;
  return { email: user.email, name: user.name ?? "", role: officeRole(user.office_role) };
}
