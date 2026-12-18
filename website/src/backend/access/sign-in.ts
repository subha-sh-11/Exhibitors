import { query } from "@/backend/core/db";
import { officeRole, type OfficeRole } from "@/shared/roles";
import { officeEmail } from "@/shared/sign-in";
import { verifyPassword } from "./passwords";
import { ADMIN_EMAIL, checkCredentials } from "./session";

/** Who this username or email and this password belong to, or null. The owner's sign-in is in .env.local; everyone else's is in the database. */
export async function checkSignIn(typed: string, password: string): Promise<{ email: string; role: OfficeRole; owner: boolean } | null> {
  const email = officeEmail(typed);
  if (checkCredentials(email, password)) return { email: ADMIN_EMAIL, role: "admin", owner: true };
  const [user] = await query<{ id: string; email: string; password_hash: string; office_role: string | null }>(
    "SELECT id, email, password_hash, office_role FROM app_users WHERE lower(email) = $1 LIMIT 1",
    [email]
  );
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  await query("UPDATE app_users SET last_sign_in = now() WHERE id = $1", [user.id]);
  return { email: user.email, role: officeRole(user.office_role), owner: false };
}
