import crypto from "crypto";
import { todayInIndia } from "@/backend/core/days";
import { changeMoney, query } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { listDistributors } from "@/backend/distributors";
import { salesOf, SHOW, SHOW_FROM, type ShowRow } from "@/backend/shows/common";
import { listTheatres } from "@/backend/theatres";
import { ticketTax } from "@/shared/gst";
import { round2 } from "@/shared/money";
import { isRegion, REGIONS } from "@/shared/regions";
import { shareShows, type MovieDistributor, type MovieRef, type Rent, type Share, type ShowIn, type Terms } from "@/shared/sharing";
import { readRule, type Rule, type SavedRule } from "@/shared/terms";

// The Terms page's rules and rents, each movie's distributors, and the shares they work out to.
// The working out itself is in src/shared/sharing.ts; this file only reads and saves.

// ---- Rules ----

type RuleRow = { id: string; name: string; rule: Rule; starts_on: string; ends_on: string | null; updated_at: string; updated_by: string };
export type RuleInfo = SavedRule & { updatedBy: string };

const RULE = "id, name, rule, starts_on::text AS starts_on, ends_on::text AS ends_on, updated_at, updated_by";
const ruleOf = (r: RuleRow): RuleInfo => ({
  id: r.id,
  name: r.name,
  rule: r.rule,
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  updatedAt: Number(r.updated_at),
  updatedBy: r.updated_by,
});

export const listRules = async (): Promise<RuleInfo[]> => (await query<RuleRow>(`SELECT ${RULE} FROM exhibitor_rules ORDER BY created_at, id`)).map(ruleOf);

async function getRule(id: string): Promise<RuleInfo> {
  const [row] = await query<RuleRow>(`SELECT ${RULE} FROM exhibitor_rules WHERE id = $1`, [id]);
  if (!row) throw new Problem("That rule doesn't exist any more.", 404);
  return ruleOf(row);
}

const log = (ruleId: string, what: string, who: string) => query("INSERT INTO exhibitor_rule_log (rule_id, what, who) VALUES ($1,$2,$3)", [ruleId, what, who]);

/** Adds a rule, or changes one. Sending only endsOn stops a rule from the day after. */
export async function saveRule(id: string | null, body: Record<string, unknown>, by: string): Promise<RuleInfo> {
  const before = id ? await getRule(id) : null;
  const name = words("name" in body ? body.name : before?.name, 120);
  if (!name) throw new Problem("Give the rule a name, such as Kurnool, Telugu movies.");
  let rule = before?.rule;
  if ("rule" in body || !rule) {
    const read = readRule(body.rule);
    if (!read.ok) throw new Problem(read.error);
    rule = read.value;
  }
  const startsOn = "startsOn" in body && body.startsOn ? isoDate(body.startsOn) : (before?.startsOn ?? todayInIndia());
  const endsOn = "endsOn" in body ? (body.endsOn ? isoDate(body.endsOn) : null) : (before?.endsOn ?? null);
  if (endsOn && endsOn < startsOn) throw new Problem("The last day can't be before the first.");
  const now = Date.now();
  const key = id ?? "rule-" + crypto.randomBytes(5).toString("hex");
  await query(
    id
      ? "UPDATE exhibitor_rules SET name=$2, rule=$3, starts_on=$4, ends_on=$5, updated_at=$6, updated_by=$7 WHERE id=$1"
      : "INSERT INTO exhibitor_rules (id, name, rule, starts_on, ends_on, updated_at, updated_by, created_at, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$6,$7)",
    [key, name, JSON.stringify(rule), startsOn, endsOn, now, by]
  );
  await log(key, `${id ? "Changed" : "Added"} the rule "${name}"${endsOn ? `, until ${endsOn}` : ""}`, by);
  return getRule(key);
}

export async function deleteRule(id: string, by: string) {
  const rule = await getRule(id);
  await query("DELETE FROM exhibitor_rules WHERE id = $1", [id]);
  await log(id, `Deleted the rule "${rule.name}"`, by);
}

/** The last changes to the rules and rents, newest first. */
export async function ruleLog() {
  const rows = await query<{ id: string; what: string; who: string; at: Date }>("SELECT id::text AS id, what, who, at FROM exhibitor_rule_log ORDER BY id DESC LIMIT 60");
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}

// ---- Rents ----

type RentRow = { theatre_id: string; screen_id: string; distributor_id: string; amount: string };
const rentOf = (r: RentRow): Rent & { theatreId: string } => ({
  theatreId: r.theatre_id,
  screenId: r.screen_id,
  distributorId: r.distributor_id || null,
  amount: Number(r.amount),
});

export const listRents = async () => (await query<RentRow>("SELECT theatre_id, screen_id, distributor_id, amount FROM exhibitor_rents")).map(rentOf);

/** Saves the boxes changed on the rents grid. An empty box takes that rent away. */
export async function saveRents(body: Record<string, unknown>, by: string) {
  const sent = Array.isArray(body.rents) ? (body.rents as Record<string, unknown>[]) : [];
  if (sent.length > 2000) throw new Problem("That's too many rents at once.");
  const theatres = await listTheatres();
  const screens = new Map(theatres.flatMap((t) => t.screens.map((s) => [s.id, t] as const)));
  const known = new Set((await listDistributors()).map((d) => d.id));
  const changes = sent.map((r) => {
    const screenId = String(r?.screenId ?? "");
    const theatre = screens.get(screenId);
    if (!theatre) throw new Problem("One of those screens isn't in the list any more. Open the page again.");
    const distributorId = r?.distributorId ? String(r.distributorId) : "";
    if (distributorId && !known.has(distributorId)) throw new Problem("One of those distributors isn't in the list any more. Open the page again.");
    const empty = r?.amount === "" || r?.amount === null || r?.amount === undefined;
    return { theatreId: theatre.id, screenId, distributorId, amount: empty ? null : readMoney(String(r.amount).replace(/,/g, ""), "A rent") };
  });
  await changeMoney(async (client) => {
    for (const c of changes) {
      if (c.amount === null || c.amount === 0) {
        await client.query("DELETE FROM exhibitor_rents WHERE screen_id = $1 AND distributor_id = $2", [c.screenId, c.distributorId]);
      } else {
        await client.query(
          `INSERT INTO exhibitor_rents (theatre_id, screen_id, distributor_id, amount) VALUES ($1,$2,$3,$4)
           ON CONFLICT (screen_id, distributor_id) DO UPDATE SET amount = EXCLUDED.amount, theatre_id = EXCLUDED.theatre_id`,
          [c.theatreId, c.screenId, c.distributorId, c.amount]
        );
      }
    }
    if (changes.length) {
      await client.query("INSERT INTO exhibitor_rule_log (what, who) VALUES ($1,$2)", [`Changed ${changes.length} ${changes.length === 1 ? "rent" : "rents"}`, by]);
    }
  });
  return listRents();
}

// ---- A movie's distributors ----

type MovieDistributorRow = { movie_id: string; region: string; theatre_id: string; distributor_id: string };
const movieDistributorOf = (r: MovieDistributorRow): MovieDistributor => ({
  movieId: r.movie_id,
  region: r.region || null,
  theatreId: r.theatre_id || null,
  distributorId: r.distributor_id,
});

const DISTRIBUTOR = "SELECT movie_id, region, theatre_id, distributor_id FROM exhibitor_movie_distributors";

/** Who distributes a movie in each region, and at any theatre where it differs. */
export async function movieDistributors(movieId: string) {
  const rows = (await query<MovieDistributorRow>(`${DISTRIBUTOR} WHERE movie_id = $1`, [movieId])).map(movieDistributorOf);
  return {
    regions: Object.fromEntries(REGIONS.map((r) => [r, rows.find((d) => d.region === r)?.distributorId ?? ""])) as Record<string, string>,
    theatres: rows.filter((d) => d.theatreId).map((d) => ({ theatreId: d.theatreId!, distributorId: d.distributorId })),
  };
}

export async function saveMovieDistributors(movieId: string, body: Record<string, unknown>) {
  if (!(await query("SELECT 1 FROM movies WHERE id = $1", [movieId])).length) throw new Problem("That movie doesn't exist.", 404);
  const known = new Set((await listDistributors()).map((d) => d.id));
  const theatreIds = new Set((await listTheatres()).map((t) => t.id));
  const rows: [string, string, string][] = [];
  for (const [region, distributorId] of Object.entries((body.regions ?? {}) as Record<string, unknown>)) {
    if (!distributorId) continue;
    if (!isRegion(region) || !known.has(String(distributorId))) throw new Problem("Choose a distributor from the list for each area.");
    rows.push([region, "", String(distributorId)]);
  }
  for (const t of Array.isArray(body.theatres) ? (body.theatres as Record<string, unknown>[]) : []) {
    const [theatreId, distributorId] = [String(t?.theatreId ?? ""), String(t?.distributorId ?? "")];
    if (!theatreId && !distributorId) continue;
    if (!theatreIds.has(theatreId) || !known.has(distributorId)) throw new Problem("Choose the theatre and its distributor from the lists.");
    if (rows.some((r) => r[1] === theatreId)) throw new Problem("A theatre is listed twice.");
    rows.push(["", theatreId, distributorId]);
  }
  await changeMoney(async (client) => {
    await client.query("DELETE FROM exhibitor_movie_distributors WHERE movie_id = $1", [movieId]);
    for (const [region, theatreId, distributorId] of rows) {
      await client.query("INSERT INTO exhibitor_movie_distributors (movie_id, region, theatre_id, distributor_id) VALUES ($1,$2,$3,$4)", [movieId, region, theatreId, distributorId]);
    }
  });
  return movieDistributors(movieId);
}

// ---- Working the shares out ----

type MovieRow = { id: string; language: string; release_on: string | null; is_rerelease: boolean; is_dubbed: boolean; national_from: string | null };

/** Everything the rules look at, read once. */
export async function loadTerms(): Promise<Terms> {
  const [rules, rents, distributors, theatres, movies, theirs] = await Promise.all([
    listRules(),
    listRents(),
    query<{ id: string; name: string; national: boolean }>("SELECT id, name, is_national AS national FROM exhibitor_distributors"),
    listTheatres({ withDeleted: true }),
    query<MovieRow>("SELECT id, language, release_on::text AS release_on, is_rerelease, is_dubbed, national_from::text AS national_from FROM movies"),
    query<MovieDistributorRow>(DISTRIBUTOR),
  ]);
  return {
    rules,
    rents,
    distributors,
    theatres: theatres.map((t) => ({ id: t.id, region: t.region, type: t.type })),
    movies: movies.map(
      (m): MovieRef => ({ id: m.id, language: m.language, releaseOn: m.release_on, isRerelease: m.is_rerelease, isDubbed: m.is_dubbed, nationalFrom: m.national_from })
    ),
    movieDistributors: theirs.map(movieDistributorOf),
    today: todayInIndia(),
  };
}

export type SharedShow = { row: ShowRow; net: number; share: Share };

/**
 * Every show that ran of these movies, each with its share. It takes all of a movie's shows, not one
 * day's, since a block of 28 is counted from the movie's first show at a screen.
 */
export async function sharesOfMovies(movieIds: string[]): Promise<SharedShow[]> {
  const ids = [...new Set(movieIds.filter(Boolean))];
  if (!ids.length) return [];
  const [terms, rows] = await Promise.all([
    loadTerms(),
    query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.movie_id = ANY($1) AND s.reason IS NULL`, [ids]),
  ]);
  const shows = rows.map((r): ShowIn => {
    const sales = salesOf(r);
    return { id: r.id, theatreId: r.theatre_id, screenId: r.screen_id, movieId: r.movie_id, date: r.day, time: r.time, net: ticketTax(sales.tickets, sales.is3d, sales.mc).nett };
  });
  const shares = shareShows(shows, terms);
  return rows.flatMap((row, i) => {
    const share = shares.get(row.id);
    return share ? [{ row, net: shows[i].net, share }] : [];
  });
}

// ---- The Terms page ----

/** Everything the Terms page shows and picks from. */
export async function termsPage() {
  const [rules, rents, theatres, distributors, movies, changes] = await Promise.all([
    listRules(),
    listRents(),
    listTheatres(),
    listDistributors(),
    query<{ id: string; name: string }>("SELECT id, name FROM movies ORDER BY release_on DESC NULLS LAST, created_at DESC"),
    ruleLog(),
  ]);
  return {
    rules,
    rents,
    theatres: theatres
      .map((t) => ({ id: t.id, name: t.name, centre: t.centre, region: t.region, type: t.type, screens: t.screens.map((s) => ({ id: s.id, name: s.name })) }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.centre.localeCompare(b.centre)),
    distributors: distributors.map((d) => ({ id: d.id, name: d.name, national: d.national })),
    movies,
    changes,
    today: todayInIndia(),
  };
}
export type TermsPage = Awaited<ReturnType<typeof termsPage>>;

/**
 * "Try it": what the rules would give for a made-up week or block, so the office can check a rule
 * before trusting it. The net is spread evenly over the period's shows, on days counted from the
 * movie's release.
 */
export async function tryTerms(body: Record<string, unknown>) {
  const terms = await loadTerms();
  const movie = terms.movies.find((m) => m.id === body.movieId);
  if (!movie) throw new Problem("Choose a movie.");
  const theatre = (await listTheatres()).find((t) => t.screens.some((s) => s.id === body.screenId));
  if (!theatre) throw new Problem("Choose a theatre.");
  const screenId = String(body.screenId);
  const period = Number(body.period);
  if (!Number.isInteger(period) || period < 1 || period > 52) throw new Problem("Choose which week or block, from 1 to 52.");
  const net = readMoney(String(body.net ?? "").replace(/,/g, ""), "The net");
  const start = movie.releaseOn ?? terms.today;
  const dayAt = (n: number) => new Date(Date.parse(`${start}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const show = (i: number, date: string, amount: number): ShowIn => ({ id: `try-${i}`, theatreId: theatre.id, screenId, movieId: movie.id, date, time: `${String(10 + (i % 4) * 3).padStart(2, "0")}:00`, net: amount });
  // Far enough ahead that every week counts as over.
  const all = { ...terms, today: "9999-12-31" };

  // Which rule fits a show in that week decides how the period is counted.
  const probe = shareShows([show(0, dayAt((period - 1) * 7), net)], all).get("try-0")!;
  const rule = terms.rules.find((r) => r.id === probe.ruleId);
  let shares: Share[] = [probe];
  let shows = 1;
  if (rule?.rule.period.by === "shows") {
    const { size } = rule.rule.period;
    shows = size;
    // The earlier blocks are there only so this one is counted as block number `period`.
    const made = Array.from({ length: period * size }, (_, i) =>
      show(i, dayAt(Math.floor(i / 4)), i < (period - 1) * size ? 0 : i < period * size - 1 ? round2(net / size) : round2(net - round2(net / size) * (size - 1)))
    );
    const worked = shareShows(made, all);
    shares = made.slice((period - 1) * size).map((s) => worked.get(s.id)!);
  }
  const [first] = shares;
  const total = (pick: (s: Share) => number | null) => (shares.some((s) => pick(s) === null) ? null : round2(shares.reduce((n, s) => n + pick(s)!, 0)));
  return {
    distributor: first.distributor,
    ruleId: first.ruleId,
    rule: first.rule,
    period: first.periodLabel,
    shows,
    net,
    rent: first.rent,
    pct: first.pct,
    distributorAmt: total((s) => s.distributorAmt),
    svcAmt: total((s) => s.svcAmt),
    settled: shares.every((s) => s.settled),
    note: first.note,
  };
}
export type Tried = Awaited<ReturnType<typeof tryTerms>>;
