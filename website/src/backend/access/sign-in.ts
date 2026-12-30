import { query } from "@/backend/core/db";
import { Problem } from "@/backend/core/problem";
import { officeEmail } from "@/shared/sign-in";
import { verifyPassword } from "./passwords";
import { ADMIN_EMAIL, checkCredentials } from "./session";

/** Wrong passwords in a row before someone has to wait, and how long they wait. */
export const MAX_TRIES = 5;
export const TRIES_WINDOW_MS = 10 * 60 * 1000;

/** The admin this username or email and this password belong to, or null. The owner's sign-in is in .env.local; other admins are in the database.
 *  Too many wrong tries make an admin wait. The owner never does, so nobody can lock them out: their password has to be a long one. */
export async function checkSignIn(typed: string, password: string): Promise<{ email: string; owner: boolean } | null> {
  const email = officeEmail(typed);
  if (checkCredentials(email, password)) return { email: ADMIN_EMAIL, owner: true };
  // Counting the try first means guesses sent at the same time can't get past the limit.
  const [user] = await query<{ id: string; email: string; password_hash: string; wrong_tries: number }>(
    `UPDATE app_users SET wrong_tries = CASE WHEN wrong_at > $2 THEN wrong_tries + 1 ELSE 1 END,
            wrong_at = CASE WHEN wrong_at > $2 AND wrong_tries >= $3 THEN wrong_at ELSE now() END
      WHERE lower(email) = $1 AND office_role = 'admin' RETURNING id, email, password_hash, wrong_tries`,
    [email, new Date(Date.now() - TRIES_WINDOW_MS), MAX_TRIES]
  );
  if (user && user.wrong_tries > MAX_TRIES) throw new Problem("Too many wrong tries. Wait 10 minutes and try again.", 429);
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  await query("UPDATE app_users SET last_sign_in = now(), wrong_tries = 0, wrong_at = NULL WHERE id = $1", [user.id]);
  return { email: user.email, owner: false };
}
