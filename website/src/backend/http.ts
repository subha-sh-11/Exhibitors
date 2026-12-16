import { NextResponse } from "next/server";
import { signedIn, type Who } from "@/backend/access/office";
import { Problem } from "@/backend/core/problem";
import { can, ROLES, type Right } from "@/shared/roles";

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

/** The person's email if their role has one of these rights, or a refusal. Every change needs this. */
export async function requireRight(...anyOf: Right[]): Promise<string> {
  const who = await requireOffice();
  if (!can(who.role, ...anyOf)) throw new Problem(`Your role, ${ROLES[who.role].name}, can't do this. Ask the admin.`, 403);
  return who.email;
}

/** Anyone signed in at the office, whatever their role. */
export async function requireOffice(): Promise<Who> {
  const who = await signedIn();
  if (!who) throw new Problem("Sign in again.", 401);
  return who;
}
