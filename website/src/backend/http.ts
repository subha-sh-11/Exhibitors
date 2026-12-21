import { NextResponse } from "next/server";
import { signedIn, type Who } from "@/backend/access/office";
import { Problem } from "@/backend/core/problem";

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}

/** Runs a route, and turns a Problem into an answer the page or the app can show. */
export const answer = (work: () => Promise<unknown>) => answerWith(async () => NextResponse.json(await work()));

/** The same, for a route that sends something other than JSON, such as a file. */
export async function answerWith(work: () => Promise<Response>) {
  try {
    return await work();
  } catch (e) {
    // `message` is what the phone app reads, `error` what the website reads.
    if (e instanceof Problem) return NextResponse.json({ message: e.message, error: e.message }, { status: e.status });
    console.error("[exhibitor]", e);
    const message = "Something went wrong. Try again.";
    return NextResponse.json({ message, error: message }, { status: 500 });
  }
}

/** The admin signed in to the website, or a refusal. Every website route needs this. */
export async function requireAdmin(): Promise<Who> {
  const who = await signedIn();
  if (!who) throw new Problem("Sign in again.", 401);
  return who;
}
