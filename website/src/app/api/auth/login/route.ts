import { NextResponse } from "next/server";
import { recordLogin } from "@/backend/access/login-history";
import { SESSION_COOKIE, SESSION_MAX_AGE, signInReady, signSession, USER_SESSION_COOKIE } from "@/backend/access/session";
import { checkSignIn } from "@/backend/access/sign-in";
import { isRepSignIn } from "@/backend/reps";
import type { OfficeRole } from "@/shared/roles";

const HOME = "/admin/dashboard";
const cookieOpts = {
  httpOnly: true as const,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// One person at a time: signing in as someone else replaces whoever was here.
// The owner, whose sign-in is in .env.local, has a cookie of their own.
async function welcome(req: Request, email: string, role: OfficeRole, owner: boolean) {
  const res = NextResponse.json({ role, redirect: HOME });
  res.cookies.set(owner ? SESSION_COOKIE : USER_SESSION_COOKIE, signSession(email), { ...cookieOpts, maxAge: SESSION_MAX_AGE });
  res.cookies.set(owner ? USER_SESSION_COOKIE : SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  await recordLogin(req, email, role);
  return res;
}

export async function POST(req: Request) {
  if (!signInReady) {
    return NextResponse.json({ error: "Set ADMIN_PASSWORD and AUTH_SECRET first (see the README)." }, { status: 503 });
  }
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const email = String(body.email ?? "");
  const password = String(body.password ?? "");

  const who = await checkSignIn(email, password);
  if (who) return welcome(req, who.email, who.role, who.owner);
  if (await isRepSignIn(email, password)) {
    return NextResponse.json({ error: "This is a representative's sign-in. It works on the phone app, not on this website." }, { status: 403 });
  }
  return NextResponse.json({ error: "That username or password isn't right." }, { status: 401 });
}
