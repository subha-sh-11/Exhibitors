// A sharing rule: who it's for, how its shows are counted, an optional check, and what the distributor
// gets. The office fills these in on the Terms page instead of writing a formula, so a rule can't be
// malformed and anyone can read it. sharing.ts works a rule out; this file is its shape and its wording.
//
// Pure rules shared by the server and the pages. No server-only imports.

import type { Result } from "./lines.ts";

/** Who a rule is for. An empty list, "any" or null leaves that part open. */
export type Scope = {
  theatreIds: string[];
  /** Only theatres of this kind. Used when no theatres are named. */
  kind: "any" | "multiplex" | "single";
  distributorIds: string[];
  /** Only distributors marked as national. */
  national: boolean;
  language: "any" | "telugu" | "other";
  movie: "any" | "new" | "rerelease" | "dubbed";
  /** One movie only: terms agreed for it alone. */
  movieId: string | null;
};

/** Weeks of seven days from the movie's release, or blocks of so many shows at a screen. */
export type Period = { by: "week" } | { by: "shows"; size: number };

export type Check =
  | { kind: "none" }
  /** The period's net is at least so many times the screen's rent. */
  | { kind: "rent"; times: number }
  /** The movie's "India collection passed" tick is on by the show's day. */
  | { kind: "national" };

export type Outcome =
  /** A % of net for each week or block. The last carries on; none yet means the office hasn't set them. */
  | { kind: "percent"; weekly: number[] }
  /** The screen's rent for the period, whatever the net. */
  | { kind: "rent" }
  /** Points added to whatever % another rule gives, such as +2.5. */
  | { kind: "points"; points: number }
  /** The office works it out themselves. */
  | { kind: "byHand" };

export type Rule = {
  scope: Scope;
  period: Period;
  check: Check;
  /** What the distributor gets, or when there's a check, what they get when it passes. */
  then: Outcome;
  /** What they get when the check fails. Null with no check, and for points, which then add nothing. */
  otherwise: Outcome | null;
};

export type SavedRule = {
  id: string;
  name: string;
  rule: Rule;
  /** YYYY-MM-DD. A show on or after this day, and on or before endsOn when there is one, can use the rule. */
  startsOn: string;
  endsOn: string | null;
  updatedAt: number;
};

export const USUAL_BLOCK = 28;
export const MOST_WEEKS = 12;
export const EVERYONE: Scope = { theatreIds: [], kind: "any", distributorIds: [], national: false, language: "any", movie: "any", movieId: null };

/** A rule that adds points on top of another's %, and never decides the share by itself. */
export const isOnTop = (rule: Rule) => rule.then.kind === "points";

// ---- Reading a rule a page sent ----

const fail = (error: string): Result<never> => ({ ok: false, error });
const oneOf = <T extends string>(v: unknown, all: readonly T[]): T | null => (all.includes(v as T) ? (v as T) : null);
const idList = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x ?? "").trim()).filter(Boolean))].slice(0, 500) : []);

function readOutcome(input: unknown, what: string): Result<Outcome> {
  const o = (input ?? {}) as Record<string, unknown>;
  const kind = oneOf(o.kind, ["percent", "rent", "points", "byHand"] as const);
  if (!kind) return fail(`Choose what the distributor gets ${what}.`);
  if (kind === "rent" || kind === "byHand") return { ok: true, value: { kind } };
  if (kind === "points") {
    const points = Number(o.points);
    if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 100) return fail("Points to add must be a number such as 2.5 or -5.");
    return { ok: true, value: { kind, points: Math.round(points * 100) / 100 } };
  }
  const weekly: number[] = [];
  for (const raw of Array.isArray(o.weekly) ? o.weekly : []) {
    if (raw === "" || raw === null || raw === undefined) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100) return fail("Each % must be between 0 and 100.");
    weekly.push(Math.round(n * 100) / 100);
  }
  if (weekly.length > MOST_WEEKS) return fail(`At most ${MOST_WEEKS} weeks. The last one carries on.`);
  return { ok: true, value: { kind, weekly } };
}

/** Checks a rule and tidies it. Its error says what to fix. */
export function readRule(input: unknown): Result<Rule> {
  const r = (input ?? {}) as Record<string, unknown>;
  const s = (r.scope ?? {}) as Record<string, unknown>;
  const scope: Scope = {
    theatreIds: idList(s.theatreIds),
    kind: oneOf(s.kind, ["any", "multiplex", "single"] as const) ?? "any",
    distributorIds: idList(s.distributorIds),
    national: s.national === true,
    language: oneOf(s.language, ["any", "telugu", "other"] as const) ?? "any",
    movie: oneOf(s.movie, ["any", "new", "rerelease", "dubbed"] as const) ?? "any",
    movieId: typeof s.movieId === "string" && s.movieId.trim() ? s.movieId.trim() : null,
  };

  const p = (r.period ?? {}) as Record<string, unknown>;
  let period: Period = { by: "week" };
  if (p.by === "shows") {
    const size = Number(p.size);
    if (!Number.isInteger(size) || size < 1 || size > 500) return fail("Shows in a block must be a whole number, such as 28.");
    period = { by: "shows", size };
  }

  const c = (r.check ?? {}) as Record<string, unknown>;
  let check: Check = { kind: "none" };
  if (c.kind === "rent") {
    const times = Number(c.times);
    if (!Number.isFinite(times) || times <= 0 || times > 100) return fail("The rent check needs a number of times, such as 2.");
    check = { kind: "rent", times: Math.round(times * 100) / 100 };
  } else if (c.kind === "national") check = { kind: "national" };

  const then = readOutcome(r.then, check.kind === "none" ? "" : "when the check passes");
  if (!then.ok) return then;
  let otherwise: Outcome | null = null;
  if (check.kind !== "none" && then.value.kind !== "points") {
    const other = readOutcome(r.otherwise, "when the check fails");
    if (!other.ok) return other;
    if (other.value.kind === "points") return fail("Points can only be the whole rule, not the other side of a check.");
    otherwise = other.value;
  }
  return { ok: true, value: { scope, period, check, then: then.value, otherwise } };
}

// ---- Saying a rule in words ----

export type Names = { theatre: (id: string) => string; distributor: (id: string) => string; movie: (id: string) => string };

const list = (items: string[], most = 4) => {
  if (items.length <= most) return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  return `${items.slice(0, most - 1).join(", ")} and ${items.length - most + 1} more`;
};
/** 55, 42.5: no trailing zeros. */
export const tidy = (n: number) => String(Math.round(n * 100) / 100);
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** "At SVC Cinemas, Kurnool · Telugu movies · Mythri". */
export function scopeWords(scope: Scope, names: Names): string {
  const where = scope.theatreIds.length
    ? `At ${list(scope.theatreIds.map(names.theatre))}`
    : scope.kind === "multiplex"
      ? "At every multiplex"
      : scope.kind === "single"
        ? "At every single screen"
        : "At every theatre";
  const parts = [where];
  if (scope.movieId) parts.push(`only for ${names.movie(scope.movieId)}`);
  else {
    const kind = { any: "", new: "new", rerelease: "re-release", dubbed: "dubbed" }[scope.movie];
    const language = { any: "", telugu: "Telugu", other: "Hindi, English and other-language" }[scope.language];
    if (kind || language) parts.push(`${[language, kind].filter(Boolean).join(" ")} movies`.replace(/^./, (c) => c.toUpperCase()));
  }
  if (scope.distributorIds.length) parts.push(`from ${list(scope.distributorIds.map(names.distributor))}`);
  else if (scope.national) parts.push("from a national distributor");
  return parts.join(", ");
}

const periodWords = (period: Period) => (period.by === "week" ? "week by week" : `every ${period.size} shows`);
const unit = (period: Period) => (period.by === "week" ? "week" : `${period.size} shows`);

function outcomeWords(o: Outcome, period: Period): string {
  if (o.kind === "rent") return "the distributor gets the rent and the theatre keeps the rest";
  if (o.kind === "byHand") return "the office works out the share by hand";
  if (o.kind === "points") return `the distributor gets ${o.points > 0 ? "+" : ""}${tidy(o.points)} points on top of their %`;
  if (!o.weekly.length) return "the distributor gets a % of net that isn't set yet";
  if (o.weekly.length === 1) return `the distributor gets ${tidy(o.weekly[0])}% of net`;
  return `the distributor gets ${o.weekly.map(tidy).join(" · ")}% of net, ${period.by === "week" ? "week by week" : "block by block"}`;
}

/** The whole rule as the office reads it on its card. */
export function sentenceOf(rule: Rule, names: Names): string {
  const who = scopeWords(rule.scope, names);
  const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
  if (rule.check.kind === "none") {
    // A % already says how it's counted, and a single flat % isn't counted at all.
    const counted = rule.then.kind === "percent" ? "" : `, ${periodWords(rule.period)}`;
    return `${who}${counted}: ${outcomeWords(rule.then, rule.period)}.`;
  }
  const test =
    rule.check.kind === "rent"
      ? `If the net of the ${unit(rule.period)} is at least ${tidy(rule.check.times)} × the rent`
      : "Once the movie's India collection has passed the mark";
  const first = `${who}, ${periodWords(rule.period)}. ${test}, ${outcomeWords(rule.then, rule.period)}.`;
  return rule.otherwise ? `${first} ${cap(`otherwise ${outcomeWords(rule.otherwise, rule.period)}.`)}` : first;
}

export { rupees };
