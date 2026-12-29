// Works out what the distributor and the theatre each get from a show, from the rules on the Terms page.
// For each show: who the distributor is in that area, which rule fits best, which week or block of shows
// it falls in, whether the rule's check passes, and so the two shares. Every answer says which rule it
// used and why, so the office can check it as they would a formula.
//
// Pure rules shared by the server and the pages. No server-only imports.

import { round2 } from "./money.ts";
import { isOnTop, rupees, tidy, type Outcome, type Rule, type SavedRule } from "./terms.ts";

export type TheatreRef = { id: string; region: string; type: "multiplex" | "single" };
export type MovieRef = { id: string; language: string; releaseOn: string | null; isRerelease: boolean; isDubbed: boolean; nationalFrom: string | null };
export type DistributorRef = { id: string; name: string; national: boolean };
/** A movie's distributor in a region, or at one theatre when theatreId is set, which comes first. */
export type MovieDistributor = { movieId: string; region: string | null; theatreId: string | null; distributorId: string };
/** A screen's rent for one block of shows, from one distributor or from any when distributorId is null. */
export type Rent = { screenId: string; distributorId: string | null; amount: number };
/** A show that ran. net is its ticket money without GST and without the maintenance charge. */
export type ShowIn = { id: string; theatreId: string; screenId: string; movieId: string; date: string; time: string | null; net: number };

export type Terms = {
  rules: SavedRule[];
  rents: Rent[];
  movieDistributors: MovieDistributor[];
  theatres: TheatreRef[];
  movies: MovieRef[];
  distributors: DistributorRef[];
  /** YYYY-MM-DD. A week isn't settled until it's over. */
  today: string;
};

export type Share = {
  distributorId: string | null;
  distributor: string;
  ruleId: string | null;
  rule: string;
  /** The week, or the block of shows, counted from 1. */
  period: number | null;
  /** "Week 2", "Shows 29–56". */
  periodLabel: string;
  /** The distributor's % of net. Null when they get the rent, or nothing is worked out yet. */
  pct: number | null;
  distributorAmt: number | null;
  svcAmt: number | null;
  /** The screen's rent for a block, and one show's part of it, when the rule looks at the rent. */
  rent: number | null;
  rentShow: number | null;
  /** False while a block or week is still running, or something is missing. */
  settled: boolean;
  /** Why, in words: which terms were used and how the check came out. */
  note: string;
};

/** One show's part of an amount spread over n of them, to the paisa. The last takes what rounding leaves. */
export const partOf = (whole: number, i: number, n: number) => (i < n - 1 ? round2(whole / n) : round2(whole - round2(whole / n) * (n - 1)));

const DAY = 86_400_000;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** A movie with no language typed counts as Telugu, as most of them are. */
export const languageOf = (language: string): "telugu" | "other" => (!language.trim() || /telugu/i.test(language) ? "telugu" : "other");

type Facts = { show: ShowIn; theatre: TheatreRef; movie: MovieRef; distributor: DistributorRef | null };

function fits(saved: SavedRule, f: Facts): boolean {
  const s = saved.rule.scope;
  if (f.show.date < saved.startsOn || (saved.endsOn && f.show.date > saved.endsOn)) return false;
  if (s.theatreIds.length ? !s.theatreIds.includes(f.theatre.id) : s.kind !== "any" && s.kind !== f.theatre.type) return false;
  if (s.distributorIds.length && !(f.distributor && s.distributorIds.includes(f.distributor.id))) return false;
  if (s.national && !f.distributor?.national) return false;
  if (s.language !== "any" && s.language !== languageOf(f.movie.language)) return false;
  if (s.movieId) return s.movieId === f.movie.id;
  if (s.movie === "rerelease") return f.movie.isRerelease;
  if (s.movie === "dubbed") return f.movie.isDubbed;
  if (s.movie === "new") return !f.movie.isRerelease && !f.movie.isDubbed;
  return true;
}

/**
 * How closely a rule is aimed: one movie first, then a kind of movie, a distributor, named theatres
 * (fewer is closer), a language, a kind of theatre. The closest rule that fits is the one used.
 */
export function closeness(rule: Rule): number {
  const s = rule.scope;
  return (
    (s.movieId ? 100 : 0) +
    (!s.movieId && s.movie !== "any" ? 40 : 0) +
    (s.distributorIds.length ? 20 : s.national ? 15 : 0) +
    (s.theatreIds.length ? 10 + 1 / s.theatreIds.length : 0) +
    (s.language !== "any" ? 2 : 0) +
    (!s.theatreIds.length && s.kind !== "any" ? 1 : 0)
  );
}

const best = (rules: SavedRule[]) =>
  rules.reduce<SavedRule | null>((top, r) => {
    if (!top) return r;
    const [a, b] = [closeness(r.rule), closeness(top.rule)];
    return a > b || (a === b && (r.startsOn > top.startsOn || (r.startsOn === top.startsOn && r.updatedAt > top.updatedAt))) ? r : top;
  }, null);

const NOTHING = { ruleId: null, rule: "", period: null, periodLabel: "", pct: null, distributorAmt: null, svcAmt: null, rent: null, rentShow: null, settled: false };

/**
 * Every show's shares. The list must hold every show that ran of each movie at each screen it covers,
 * not only one day's, since a block of 28 is counted from the movie's first show there.
 */
export function shareShows(shows: ShowIn[], terms: Terms): Map<string, Share> {
  const theatres = new Map(terms.theatres.map((t) => [t.id, t]));
  const movies = new Map(terms.movies.map((m) => [m.id, m]));
  const distributors = new Map(terms.distributors.map((d) => [d.id, d]));
  const shareRules = terms.rules.filter((r) => !isOnTop(r.rule));
  const onTop = terms.rules.filter((r) => isOnTop(r.rule));
  const out = new Map<string, Share>();

  const distributorOf = (movieId: string, theatre: TheatreRef) => {
    const mine = terms.movieDistributors.filter((d) => d.movieId === movieId);
    const pick = mine.find((d) => d.theatreId === theatre.id) ?? mine.find((d) => !d.theatreId && d.region === theatre.region);
    return (pick && distributors.get(pick.distributorId)) || null;
  };
  const rentOf = (screenId: string, distributorId: string | null) =>
    (terms.rents.find((r) => r.screenId === screenId && distributorId && r.distributorId === distributorId) ??
      terms.rents.find((r) => r.screenId === screenId && !r.distributorId))?.amount ?? null;

  // Each movie's shows at each screen, in the order they ran, and its first day at each theatre.
  const inOrder = [...shows].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99") || a.id.localeCompare(b.id));
  const runs = new Map<string, ShowIn[]>();
  const firstDay = new Map<string, string>();
  for (const s of inOrder) {
    const key = `${s.movieId}|${s.screenId}`;
    if (!runs.has(key)) runs.set(key, []);
    runs.get(key)!.push(s);
    if (!firstDay.has(`${s.movieId}|${s.theatreId}`)) firstDay.set(`${s.movieId}|${s.theatreId}`, s.date);
  }

  for (const run of runs.values()) {
    // The shows of this run that fall under the same rule and the same week or block are settled together.
    const groups = new Map<string, { saved: SavedRule; period: number; facts: Facts[]; whole: ShowIn[]; over: boolean; label: string }>();

    run.forEach((show, at) => {
      const theatre = theatres.get(show.theatreId);
      const movie = movies.get(show.movieId);
      if (!theatre || !movie) return;
      const distributor = distributorOf(movie.id, theatre);
      const facts: Facts = { show, theatre, movie, distributor };
      const who = { distributorId: distributor?.id ?? null, distributor: distributor?.name ?? "" };
      const saved = best(shareRules.filter((r) => fits(r, facts)));
      if (!saved) {
        const note = distributor ? "No rule on the Terms page fits this show yet" : "No distributor is set for this movie in this area, and no rule fits without one";
        out.set(show.id, { ...NOTHING, ...who, note });
        return;
      }
      const { period: by } = saved.rule;
      let period: number, label: string, whole: ShowIn[], over: boolean;
      if (by.by === "shows") {
        period = Math.floor(at / by.size) + 1;
        const from = (period - 1) * by.size;
        whole = run.slice(from, from + by.size);
        over = whole.length === by.size;
        label = `Shows ${from + 1}–${from + by.size}`;
      } else {
        const start = movie.releaseOn ?? firstDay.get(`${movie.id}|${theatre.id}`)!;
        period = Math.max(1, Math.floor(daysFrom(start, show.date) / 7) + 1);
        const [first, last] = [addDays(start, (period - 1) * 7), addDays(start, period * 7 - 1)];
        whole = run.filter((s) => (period === 1 ? s.date <= last : s.date >= first && s.date <= last));
        over = last < terms.today;
        label = `Week ${period}`;
      }
      const key = `${saved.id}|${period}`;
      if (!groups.has(key)) groups.set(key, { saved, period, facts: [], whole, over, label });
      groups.get(key)!.facts.push(facts);
    });

    for (const g of groups.values()) {
      const { rule } = g.saved;
      const first = g.facts[0];
      const rent = rentOf(first.show.screenId, first.distributor?.id ?? null);
      const usesRent = rule.check.kind === "rent" || rule.then.kind === "rent" || rule.otherwise?.kind === "rent";
      const size = rule.period.by === "shows" ? rule.period.size : g.whole.length;
      const base = {
        ruleId: g.saved.id,
        rule: g.saved.name,
        period: g.period,
        periodLabel: g.label,
        rent: usesRent ? rent : null,
        rentShow: usesRent && rent !== null && rule.period.by === "shows" ? round2(rent / rule.period.size) : null,
      };
      const whoOf = (f: Facts) => ({ distributorId: f.distributor?.id ?? null, distributor: f.distributor?.name ?? "" });
      const unsettled = (note: string) =>
        g.facts.forEach((f) => out.set(f.show.id, { ...NOTHING, ...base, ...whoOf(f), note: `${g.label}: ${note}` }));

      const net = round2(g.whole.reduce((n, s) => n + s.net, 0));
      let checkNote = "";
      /** Which side of the rule each show gets. A check on the rent is one answer for the whole period. */
      let sideOf: (f: Facts) => Outcome | null = () => rule.then;

      if (usesRent && rent === null) {
        unsettled("no rent is set for this screen on the Terms page");
        continue;
      }
      if (usesRent && !g.over) {
        const needs = rule.check.kind === "rent" ? `, the rent works out at ${rupees(rule.check.times * rent!)}` : "";
        unsettled(
          rule.period.by === "shows"
            ? `${g.whole.length} of ${size} shows so far, net ${rupees(net)}${needs}`
            : `the week isn't over, net so far ${rupees(net)}${needs}`
        );
        continue;
      }
      if (rule.check.kind === "rent") {
        const mark = round2(rule.check.times * rent!);
        const passed = net >= mark;
        checkNote = passed
          ? `rent worked out (net ${rupees(net)} is at least ${tidy(rule.check.times)} × ${rupees(rent!)})`
          : `rent not reached (net ${rupees(net)} is under ${tidy(rule.check.times)} × ${rupees(rent!)})`;
        sideOf = () => (passed ? rule.then : rule.otherwise);
      } else if (rule.check.kind === "national") {
        sideOf = (f) => (f.movie.nationalFrom && f.show.date >= f.movie.nationalFrom ? rule.then : rule.otherwise);
      }

      g.facts.forEach((f) => {
        const side = sideOf(f);
        const who = whoOf(f);
        const say = (text: string) => [g.label, checkNote, text].filter(Boolean).join(": ");
        if (!side || side.kind === "points") return void out.set(f.show.id, { ...NOTHING, ...base, ...who, note: say("nothing is set for this case") });
        if (side.kind === "byHand") return void out.set(f.show.id, { ...NOTHING, ...base, ...who, note: say("worked out by hand") });
        if (side.kind === "rent") {
          const at = g.whole.findIndex((s) => s.id === f.show.id);
          const amount = partOf(rent!, at, g.whole.length);
          out.set(f.show.id, {
            ...base, ...who, pct: null, distributorAmt: amount, svcAmt: round2(f.show.net - amount), settled: true,
            note: say(`the distributor gets the rent of ${rupees(rent!)}`),
          });
          return;
        }
        if (!side.weekly.length) return void out.set(f.show.id, { ...NOTHING, ...base, ...who, note: say("the % for this isn't set on the Terms page yet") });
        const own = side.weekly[Math.min(g.period, side.weekly.length) - 1];
        const extra = onTop
          .filter((r) => fits(r, f))
          .filter((r) => r.rule.check.kind === "none" || (r.rule.check.kind === "national" && f.movie.nationalFrom && f.show.date >= f.movie.nationalFrom))
          .reduce((n, r) => n + (r.rule.then.kind === "points" ? r.rule.then.points : 0), 0);
        const pct = Math.min(100, Math.max(0, round2(own + extra)));
        const amount = round2((f.show.net * pct) / 100);
        out.set(f.show.id, {
          ...base, ...who, pct, distributorAmt: amount, svcAmt: round2(f.show.net - amount), settled: true,
          note: say(`${tidy(pct)}% to the distributor${extra ? ` (${tidy(own)}% ${extra > 0 ? "+" : "−"} ${tidy(Math.abs(extra))})` : ""}`),
        });
      });
    }
  }
  return out;
}
