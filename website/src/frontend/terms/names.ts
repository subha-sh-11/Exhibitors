import type { TermsPage } from "@/backend/sharing/store";
import { isOnTop, tidy, type Names, type Outcome, type Period, type Rule } from "@/shared/terms";

/** How a rule's sentence names the theatres, distributors and movies it's for. */
export function namesOf(data: Pick<TermsPage, "theatres" | "distributors" | "movies">): Names {
  const theatres = new Map(data.theatres.map((t) => [t.id, t]));
  // Two of the company's theatres share a name, such as TBR, so the place is said too.
  const shared = new Set(data.theatres.filter((t) => data.theatres.some((o) => o.id !== t.id && o.name === t.name)).map((t) => t.id));
  return {
    theatre: (id) => {
      const t = theatres.get(id);
      return t ? (shared.has(id) ? `${t.name} ${t.centre}` : t.name) : "a deleted theatre";
    },
    distributor: (id) => data.distributors.find((d) => d.id === id)?.name ?? "a deleted distributor",
    movie: (id) => data.movies.find((m) => m.id === id)?.name ?? "a deleted movie",
  };
}

export type Group = "multiplex" | "single" | "special";
export const GROUPS: [Group, string, string][] = [
  ["multiplex", "Multiplexes", "The usual terms at the multiplexes."],
  ["single", "Single screens", "The usual terms at the single screens, on a % or on rent."],
  ["special", "Special cases", "These come before the usual terms when a show fits them: one movie, a kind of movie, or points on top."],
];

/** Where a rule sits on the page. */
export function groupOf(rule: Rule, theatres: TermsPage["theatres"]): Group {
  const s = rule.scope;
  if (isOnTop(rule) || s.movieId || s.movie !== "any" || s.national) return "special";
  const kinds = s.theatreIds.length ? s.theatreIds.map((id) => theatres.find((t) => t.id === id)?.type) : [s.kind];
  return kinds.every((k) => k === "multiplex") ? "multiplex" : "single";
}

export type Step = { label: string; value: string; unset?: boolean };
/** A rule at a glance: its numbers in small boxes, with a few words before each run of them. */
export type Glance = { lead: string; steps: Step[] }[];

function stepsOf(o: Outcome, period: Period): Step[] {
  if (o.kind === "rent") return [{ label: "Gets", value: "The rent" }];
  if (o.kind === "byHand") return [{ label: "Share", value: "By hand" }];
  if (o.kind === "points") return [{ label: "On top", value: `${o.points > 0 ? "+" : ""}${tidy(o.points)}` }];
  if (!o.weekly.length) return [{ label: "%", value: "Not set", unset: true }];
  if (o.weekly.length === 1) return [{ label: "Flat", value: `${tidy(o.weekly[0])}%` }];
  const unit = period.by === "week" ? "Wk" : "Block";
  return o.weekly.map((w, i) => ({ label: `${unit} ${i + 1}${i === o.weekly.length - 1 ? "+" : ""}`, value: `${tidy(w)}%` }));
}

export function glanceOf(rule: Rule): Glance {
  const lead =
    rule.check.kind === "rent"
      ? `If ${rule.period.by === "week" ? "the week's" : `${rule.period.size} shows'`} net is ${tidy(rule.check.times)} × rent or more`
      : rule.check.kind === "national"
        ? "After the India mark"
        : "";
  const parts: Glance = [{ lead, steps: stepsOf(rule.then, rule.period) }];
  if (rule.otherwise) parts.push({ lead: "If not", steps: stepsOf(rule.otherwise, rule.period) });
  return parts;
}

/** The first thing the office must still fill in, or "". */
export function missing(rule: Rule): string {
  const empty = [rule.then, rule.otherwise].some((o) => o?.kind === "percent" && !o.weekly.length);
  return empty ? "% not set yet" : "";
}
