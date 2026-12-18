import { NextResponse } from "next/server";
import { SESSION_COOKIE, USER_SESSION_COOKIE } from "@/backend/access/session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(USER_SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
