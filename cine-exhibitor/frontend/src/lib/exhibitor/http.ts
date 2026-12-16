import { NextResponse } from "next/server";
import { signedIn } from "../office";
import { Problem } from "./db";

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}

/** Runs a route, and turns a Problem into an answer the page or the app can show. */
export async function answer(work: () => Promise<unknown>) {
  try {
    return NextResponse.json(await work());
  } catch (e) {
    // `message` is what the phone app reads, `error` what the office pages read.
    if (e instanceof Problem) return NextResponse.json({ message: e.message, error: e.message }, { status: e.status });
    console.error("[exhibitor]", e);
    const message = "Something went wrong. Try again.";
    return NextResponse.json({ message, error: message }, { status: 500 });
  }
}

/** The admin's email, or a refusal. Every change to setup and every approval needs this. */
export async function requireAdmin(): Promise<string> {
  const who = await signedIn();
  if (!who) throw new Problem("Sign in again.", 401);
  if (!who.admin) throw new Problem("Only the admin can do this.", 403);
  return who.email;
}

/** Anyone signed in at the office: the admin, or a user, who can only look. */
export async function requireOffice(): Promise<string> {
  const who = await signedIn();
  if (!who) throw new Problem("Sign in again.", 401);
  return who.email;
}
