import assert from "node:assert/strict";
import test from "node:test";
import { shareShows } from "./sharing.ts";
import { EVERYONE, readRule, sentenceOf } from "./terms.ts";

// Made-up theatres, movies and terms in the shape of the office's own: a single screen on rent, and a multiplex on a weekly %.

const theatres = [
  { id: "likitha", region: "Andhra Pradesh", type: "single" },
  { id: "kurnool", region: "Kurnool", type: "multiplex" },
];
const distributors = [
  { id: "svf", name: "SVF", national: false },
  { id: "jio", name: "Jio", national: true },
];
const movie = (over = {}) => ({ id: "m1", language: "Telugu", releaseOn: "2026-01-02", isRerelease: false, isDubbed: false, nationalFrom: null, ...over });
const saved = (id, rule, over = {}) => ({ id, name: id, rule, startsOn: "2020-01-01", endsOn: null, updatedAt: 1, ...over });
const percent = (weekly, scope = {}) => ({ scope: { ...EVERYONE, ...scope }, period: { by: "week" }, check: { kind: "none" }, then: { kind: "percent", weekly }, otherwise: null });
const rentRule = (weekly = [53, 45]) => ({
  scope: { ...EVERYONE, theatreIds: ["likitha"] },
  period: { by: "shows", size: 28 },
  check: { kind: "rent", times: 2 },
  then: { kind: "rent" },
  otherwise: { kind: "percent", weekly },
});
const RENT = [{ screenId: "likitha-s1", distributorId: null, amount: 306000 }];
const everywhere = [
  { movieId: "m1", region: "Andhra Pradesh", theatreId: null, distributorId: "svf" },
  { movieId: "m1", region: "Kurnool", theatreId: null, distributorId: "svf" },
];

/** n shows at Likitha, four a day from the release day, each with the same net. */
const likithaShows = (n, net, from = 0) =>
  Array.from({ length: n }, (_, i) => {
    const day = new Date(Date.UTC(2026, 0, 2 + Math.floor((from + i) / 4))).toISOString().slice(0, 10);
    return { id: `s${from + i + 1}`, theatreId: "likitha", screenId: "likitha-s1", movieId: "m1", date: day, time: `${10 + ((from + i) % 4) * 3}:00`, net };
  });
const terms = (over = {}) => ({ rules: [saved("rent", rentRule())], rents: RENT, movieDistributors: everywhere, theatres, movies: [movie()], distributors, today: "2026-06-01", ...over });
const sum = (shares, key) => Math.round([...shares.values()].reduce((n, s) => n + (s[key] ?? 0), 0) * 100) / 100;

test("28 shows that pass double the rent: the distributor gets the rent, to the paisa", () => {
  const shares = shareShows(likithaShows(28, 25000), terms()); // net 7,00,000
  assert.equal(sum(shares, "distributorAmt"), 306000);
  assert.equal(sum(shares, "svcAmt"), 394000);
  const one = shares.get("s1");
  assert.equal(one.settled, true);
  assert.equal(one.pct, null);
  assert.equal(one.distributor, "SVF");
  assert.equal(one.rentShow, 10928.57);
  assert.match(one.note, /Shows 1–28: rent worked out/);
});

test("28 shows under double the rent: the first week's % instead", () => {
  const shares = shareShows(likithaShows(28, 20000), terms()); // net 5,60,000 < 6,12,000
  assert.equal(shares.get("s5").pct, 53);
  assert.equal(shares.get("s5").distributorAmt, 10600);
  assert.equal(shares.get("s5").svcAmt, 9400);
  assert.match(shares.get("s5").note, /rent not reached/);
});

test("each block of 28 is checked on its own, and the second uses the second %", () => {
  const shows = [...likithaShows(28, 25000), ...likithaShows(28, 10000, 28)];
  const shares = shareShows(shows, terms());
  assert.equal(shares.get("s28").distributorAmt !== null && shares.get("s28").pct === null, true);
  assert.equal(shares.get("s29").periodLabel, "Shows 29–56");
  assert.equal(shares.get("s29").pct, 45);
  assert.equal(shares.get("s56").distributorAmt, 4500);
});

test("a block still running isn't settled, and says how far it has got", () => {
  const shares = shareShows(likithaShows(12, 25000), terms());
  const one = shares.get("s12");
  assert.equal(one.settled, false);
  assert.equal(one.distributorAmt, null);
  assert.equal(one.rent, 306000);
  assert.match(one.note, /12 of 28 shows so far, net ₹3,00,000, the rent works out at ₹6,12,000/);
});

test("a rent from one distributor comes before the rent from any", () => {
  const rents = [...RENT, { screenId: "likitha-s1", distributorId: "svf", amount: 280000 }];
  const shares = shareShows(likithaShows(28, 25000), terms({ rents }));
  assert.equal(sum(shares, "distributorAmt"), 280000);
});

test("a rent rule with no % set yet says so and pays nothing", () => {
  const shares = shareShows(likithaShows(28, 20000), terms({ rules: [saved("rent", rentRule([]))] }));
  assert.equal(shares.get("s1").settled, false);
  assert.match(shares.get("s1").note, /isn't set on the Terms page yet/);
});

const kurnool = (id, date, net = 10000) => ({ id, theatreId: "kurnool", screenId: "kurnool-s1", movieId: "m1", date, time: "10:00", net });
const multiplex = [
  saved("telugu", percent([55, 50, 45], { theatreIds: ["kurnool"], language: "telugu" })),
  saved("other", percent([50, 42.5], { theatreIds: ["kurnool"], language: "other" })),
];

test("a multiplex week counts from the release day, and the last % carries on", () => {
  const shows = [kurnool("a", "2026-01-02"), kurnool("b", "2026-01-08"), kurnool("c", "2026-01-09"), kurnool("d", "2026-03-01")];
  const shares = shareShows(shows, terms({ rules: multiplex }));
  assert.deepEqual(["a", "b", "c", "d"].map((id) => shares.get(id).pct), [55, 55, 50, 45]);
  assert.equal(shares.get("c").periodLabel, "Week 2");
  assert.equal(shares.get("c").distributorAmt, 5000);
});

test("a Hindi movie takes the other-language table", () => {
  const shares = shareShows([kurnool("a", "2026-01-09")], terms({ rules: multiplex, movies: [movie({ language: "Hindi" })] }));
  assert.equal(shares.get("a").pct, 42.5);
});

test("a re-release takes its flat %, and the nearest theatre's rule wins", () => {
  const rules = [
    ...multiplex,
    saved("rerelease-all", percent([50], { movie: "rerelease" })),
    saved("rerelease-kurnool", percent([40], { movie: "rerelease", theatreIds: ["kurnool"] })),
  ];
  const shares = shareShows([kurnool("a", "2026-02-20")], terms({ rules, movies: [movie({ isRerelease: true })] }));
  assert.equal(shares.get("a").pct, 40);
  assert.equal(shares.get("a").rule, "rerelease-kurnool");
});

test("points are added once the movie's India tick is on", () => {
  const bonus = saved("bonus", { scope: { ...EVERYONE, kind: "multiplex" }, period: { by: "week" }, check: { kind: "national" }, then: { kind: "points", points: 2.5 }, otherwise: null });
  const shows = [kurnool("a", "2026-01-02"), kurnool("b", "2026-01-05")];
  const shares = shareShows(shows, terms({ rules: [...multiplex, bonus], movies: [movie({ nationalFrom: "2026-01-04" })] }));
  assert.equal(shares.get("a").pct, 55);
  assert.equal(shares.get("b").pct, 57.5);
  assert.match(shares.get("b").note, /55% \+ 2\.5/);
});

test("terms agreed for one movie beat the theatre's own", () => {
  const rules = [...multiplex, saved("only-m1", percent([60], { movieId: "m1" }))];
  assert.equal(shareShows([kurnool("a", "2026-01-02")], terms({ rules })).get("a").pct, 60);
});

test("a rule stopped from a day keeps the earlier shows on the old terms", () => {
  const rules = [
    saved("old", percent([55], { theatreIds: ["kurnool"] }), { endsOn: "2026-01-31" }),
    saved("new", percent([48], { theatreIds: ["kurnool"] }), { startsOn: "2026-02-01" }),
  ];
  const shares = shareShows([kurnool("a", "2026-01-20"), kurnool("b", "2026-02-03")], terms({ rules }));
  assert.equal(shares.get("a").pct, 55);
  assert.equal(shares.get("b").pct, 48);
});

test("one theatre's own distributor comes before its area's", () => {
  const movieDistributors = [...everywhere, { movieId: "m1", region: null, theatreId: "kurnool", distributorId: "jio" }];
  const rules = [...multiplex, saved("jio", percent([45], { theatreIds: ["kurnool"], distributorIds: ["jio"] }))];
  const one = shareShows([kurnool("a", "2026-01-02")], terms({ rules, movieDistributors })).get("a");
  assert.equal(one.distributor, "Jio");
  assert.equal(one.pct, 45);
});

test("a show no rule fits says so", () => {
  const one = shareShows([kurnool("a", "2026-01-02")], terms({ rules: [], movieDistributors: [] })).get("a");
  assert.equal(one.settled, false);
  assert.match(one.note, /No distributor is set/);
});

test("a rule is checked and put into words", () => {
  const names = { theatre: () => "Likitha", distributor: () => "SVF", movie: () => "Movie" };
  const read = readRule(rentRule([53, 45]));
  assert.equal(read.ok, true);
  assert.equal(
    sentenceOf(read.value, names),
    "At Likitha, every 28 shows. If the net of the 28 shows is at least 2 × the rent, the distributor gets the rent and the theatre keeps the rest. Otherwise the distributor gets 53 · 45% of net, block by block."
  );
  assert.equal(sentenceOf(percent([55, 50], { theatreIds: ["k"], language: "telugu" }), names), "At Likitha, Telugu movies: the distributor gets 55 · 50% of net, week by week.");
  assert.equal(readRule({ ...rentRule(), check: { kind: "rent", times: 0 } }).ok, false);
  assert.equal(readRule(percent([120])).ok, false);
});
