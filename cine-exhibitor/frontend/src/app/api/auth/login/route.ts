import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  ADMIN_EMAIL,
  checkCredentials,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signInReady,
  signSession,
  USER_SESSION_COOKIE,
} from "@/lib/auth";
import { recordLogin } from "@/lib/login-history";
import { verifyPassword } from "@/lib/passwords";

const HOME = "/admin/dashboard";
const cookieOpts = {
  httpOnly: true as const,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// One person at a time: signing in as someone else replaces whoever was here.
async function welcome(req: Request, email: string, admin: boolean) {
  const res = NextResponse.json({ role: admin ? "admin" : "user", redirect: HOME });
  res.cookies.set(admin ? SESSION_COOKIE : USER_SESSION_COOKIE, signSession(email), { ...cookieOpts, maxAge: SESSION_MAX_AGE });
  res.cookies.set(admin ? USER_SESSION_COOKIE : SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  await recordLogin(req, email, admin ? "admin" : "user");
  return res;
}

export async function POST(req: Request) {
  if (!signInReady) {
    return NextResponse.json({ error: "Set ADMIN_PASSWORD and AUTH_SECRET first (see the README)." }, { status: 503 });
  }
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (checkCredentials(email, password)) return welcome(req, ADMIN_EMAIL, true);

  // Until the admin opens the Users page, the table may not exist.
  const { rows } = await pool
    .query("SELECT email, password_hash FROM app_users WHERE lower(email) = $1 LIMIT 1", [email])
    .catch((e) => {
      if (e?.code === "42P01") return { rows: [] };
      throw e;
    });
  if (rows[0] && verifyPassword(password, rows[0].password_hash)) return welcome(req, rows[0].email, false);

  return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
}
