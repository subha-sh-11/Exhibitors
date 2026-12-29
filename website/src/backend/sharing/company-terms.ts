import crypto from "crypto";
import type { PoolClient } from "pg";
import { EVERYONE, USUAL_BLOCK, type Rule, type Scope } from "@/shared/terms";

// The company's terms with its distributors as they stood in "TG Distributors sharing details.xlsx",
// put in once as ordinary rules and rents so the Terms page doesn't start empty (see db.ts). After that
// the office owns them: this never runs again, and nothing here is read when a share is worked out.
// Theatres are named as the final theatre list spells them (company-theatres.ts).

type Place = [name: string, centre: string];
const KURNOOL: Place = ["SVC Cinemas", "Kurnool"];
const ELURU: Place = ["MVR Mall", "Eluru"];
const MNCL: Place = ["Gemini", "mncl"];
const GADWAL: Place = ["SVC Venkateshwara", "Gadwal"];
const RANJANI: Place = ["Ranjani", "Vizianagaram"];
const KARMANGHAT: Place = ["Sri Laxmi", "Karmanghat"];

const DISTRIBUTORS = ["SVF", "Suresh", "Poorvi", "Annapurna", "Varahi", "Global", "Mythri", "Geetha", "Jio"];

/** The distributor's % of net, week by week. The last one carries on. */
type Weekly = { name: string; at: Place[]; weekly: number[]; language?: Scope["language"]; from?: string[]; movie?: Scope["movie"] };
const WEEKLY: Weekly[] = [
  { name: "Kurnool multiplex, Telugu", at: [KURNOOL], language: "telugu", weekly: [55, 50, 45, 40, 35, 30] },
  { name: "Eluru multiplex, Telugu", at: [ELURU], language: "telugu", weekly: [55, 50, 40] },
  { name: "Mancherial and Gadwal multiplexes, Telugu", at: [MNCL, GADWAL], language: "telugu", weekly: [55, 45, 40, 35, 30] },
  { name: "Kurnool and Eluru multiplexes, Hindi and English", at: [KURNOOL, ELURU], language: "other", weekly: [50, 42.5, 37.5, 30] },
  { name: "Mancherial and Gadwal multiplexes, Hindi and English", at: [MNCL, GADWAL], language: "other", weekly: [50, 40, 30] },
  { name: "Ranjani, SVF and Suresh", at: [RANJANI], from: ["SVF", "Suresh"], weekly: [53, 45, 40, 35, 30] },
  { name: "Ranjani, Poorvi, Annapurna and Varahi", at: [RANJANI], from: ["Poorvi", "Annapurna", "Varahi"], weekly: [55, 45, 40, 35, 30] },
  { name: "Sri Laxmi Karmanghat, SVF", at: [KARMANGHAT], from: ["SVF"], weekly: [60, 55, 40, 30] },
  { name: "Sri Laxmi Karmanghat, Mythri, Global and Geetha", at: [KARMANGHAT], from: ["Mythri", "Global", "Geetha"], weekly: [57.5, 45, 40] },
  { name: "Re-release at the multiplexes", at: [KURNOOL, ELURU, MNCL, GADWAL], movie: "rerelease", weekly: [40] },
  { name: "Re-release at Ranjani", at: [RANJANI], movie: "rerelease", weekly: [35] },
  { name: "Re-release everywhere else", at: [], movie: "rerelease", weekly: [50] },
];

/** A screen's rent for 28 shows from any distributor, in rupees. */
const AP_RENTS: [Place, screen: string, amount: number][] = [
  [["Likitha", "Sriharipuram"], "Screen 1", 306000],
  [["Seetharamaya", "Prawada"], "Screen 1", 175000],
  [["Sree Leela Mahal", "Vizianagaram"], "Screen 1", 245000],
  [["Ramalaxmana", "Srikakulam"], "Screen 1", 350000],
  [["Parthi Sai / Shirdi Sai", "Anakapalli"], "Parthi Sai", 180000],
  [["Parthi Sai / Shirdi Sai", "Anakapalli"], "Shirdi Sai", 180000],
  [["Sri Laxmi", "Payakaraopet"], "Screen 1", 245000],
  [["Sita / Tulasi Chitra", "Yellamanchili"], "Sita", 175000],
  [["Sita / Tulasi Chitra", "Yellamanchili"], "Tulasi Chitra", 175000],
  [["Apsara", "Rajam"], "Screen 1", 245000],
  // "Seetha Rama SC-1" and "Mini Seetha Rama SC-2" in the terms sheet, taken to be the Twins Theatre's two screens.
  [["Twins Theatre", "Rajam"], "Screen 1", 240000],
  [["Twins Theatre", "Rajam"], "Screen 2", 225000],
  [["Vaibhav / Vamshi / Vishnu", "Cheepurupalli"], "Vamshi", 189000],
  [["Vaibhav / Vamshi / Vishnu", "Cheepurupalli"], "Vishnu", 175000],
  [["Vaibhav / Vamshi / Vishnu", "Cheepurupalli"], "Vaibhav", 175000],
  [["TBR", "Bobbili"], "Screen 1", 175000],
  [["TBR", "Bobbili"], "Screen 2", 175000],
  [["TBR", "Parvathipuram"], "Screen 1", 175000],
  [["TBR", "Parvathipuram"], "Screen 2", 175000],
  [["TBR", "Ramabadrapuram"], "Screen 1", 175000],
];

/** Rents in Telangana differ by distributor. In thousands, as the sheet has them; 0 where it has none. */
const TG_FROM = ["SVF", "Global", "Mythri", "Geetha", "Jio"];
const TG_RENTS: [Place, ...number[]][] = [
  [["Eeshwar", "Attapur"], 504, 554, 554, 550, 600],
  [["Ramakrishna", "Shadnagar"], 125, 0, 145, 135, 200],
  [["Natraj", "Nalgonda"], 225, 0, 242, 225, 250],
  [["Poorna", "Kothagudem"], 225, 225, 225, 225, 250],
  [["Sri Tirumala", "Thandur"], 225, 0, 252, 225, 250],
  [["SuryakalaMandir", "Mahaboobabad"], 225, 0, 225, 225, 250],
  [["Vijaya", "Nizamabad"], 225, 225, 242, 225, 250],
  [["Lalithamahal", "Nizamabad"], 225, 0, 174, 225, 0],
  [["Shiva Shakthi", "Kapra"], 180, 198, 198, 207, 250],
  [["YADAGIRI", "SANTHOSH NAGAR"], 450, 0, 450, 450, 504],
  [["Tirumala", "Khammam"], 350, 0, 349, 0, 450],
  [["Mamatha Theatre", "Karimnagar"], 225, 306, 280, 0, 350],
  [["Maheshwari", "Adhilabad"], 450, 0, 315, 0, 450],
];

const STEP = "company-terms";
const FROM = "2020-01-01"; // before any show, so every show entered so far is covered

export async function addCompanyTerms(client: PoolClient): Promise<void> {
  const done = await client.query("SELECT 1 FROM exhibitor_setup WHERE step = $1", [STEP]);
  if (done.rows.length) return;

  const key = (name: string, centre: string) => `${name}|${centre}`.toLowerCase();
  const { rows: theatres } = await client.query<{ id: string; theatre: string | null; centre: string | null; screens: { id: string; name: string }[] | null }>(
    "SELECT id::text AS id, theatre, centre, screens FROM theatres WHERE removed_at IS NULL"
  );
  const theatreAt = new Map(theatres.map((t) => [key(t.theatre ?? "", t.centre ?? ""), t]));
  // A theatre the admin has renamed or deleted since is left out, and its terms are theirs to add.
  const idsOf = (places: Place[]) => places.flatMap((p) => theatreAt.get(key(...p))?.id ?? []);

  const distributor = new Map<string, string>();
  for (const name of DISTRIBUTORS) {
    const { rows } = await client.query<{ id: string }>("SELECT id FROM exhibitor_distributors WHERE lower(name) = lower($1) AND removed_at IS NULL", [name]);
    const id = rows[0]?.id ?? "dist-" + crypto.randomBytes(5).toString("hex");
    if (!rows.length) await client.query("INSERT INTO exhibitor_distributors (id, name) VALUES ($1, $2)", [id, name]);
    distributor.set(name, id);
  }

  const now = Date.now();
  const add = (name: string, rule: Rule) =>
    client.query(
      "INSERT INTO exhibitor_rules (id, name, rule, starts_on, created_at, created_by, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$5,$6)",
      ["rule-" + crypto.randomBytes(5).toString("hex"), name, JSON.stringify(rule), FROM, now, "From the terms sheets"]
    );

  for (const w of WEEKLY) {
    const theatreIds = idsOf(w.at);
    if (w.at.length && !theatreIds.length) continue;
    const scope: Scope = {
      ...EVERYONE,
      theatreIds,
      language: w.language ?? "any",
      movie: w.movie ?? "any",
      distributorIds: (w.from ?? []).map((n) => distributor.get(n)!),
    };
    await add(w.name, { scope, period: { by: "week" }, check: { kind: "none" }, then: { kind: "percent", weekly: w.weekly }, otherwise: null });
  }

  const onRent = new Set<string>();
  const rent = async (place: Place, screen: string | null, from: string | null, amount: number) => {
    const theatre = theatreAt.get(key(...place));
    const screens = (theatre?.screens ?? []).filter((s) => screen === null || s.name === screen);
    if (!theatre || !amount) return;
    for (const s of screens) {
      await client.query(
        "INSERT INTO exhibitor_rents (theatre_id, screen_id, distributor_id, amount) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [theatre.id, s.id, from ? distributor.get(from)! : "", amount]
      );
      onRent.add(theatre.id);
    }
  };
  for (const [place, screen, amount] of AP_RENTS) await rent(place, screen, null, amount);
  for (const [place, ...amounts] of TG_RENTS) for (const [i, thousands] of amounts.entries()) await rent(place, null, TG_FROM[i], thousands * 1000);

  if (onRent.size) {
    // What the distributor gets when the rent isn't reached is for the office to fill in: the sheets don't settle it.
    await add("Single screens on rent", {
      scope: { ...EVERYONE, theatreIds: [...onRent] },
      period: { by: "shows", size: USUAL_BLOCK },
      check: { kind: "rent", times: 2 },
      then: { kind: "rent" },
      otherwise: { kind: "percent", weekly: [] },
    });
  }
  await add("Dubbed movie from a national distributor", {
    scope: { ...EVERYONE, movie: "dubbed", national: true },
    period: { by: "week" },
    check: { kind: "none" },
    then: { kind: "percent", weekly: [50] },
    otherwise: null,
  });
  await add("Multiplexes, after a movie's India collection passes ₹83 crore", {
    scope: { ...EVERYONE, kind: "multiplex" },
    period: { by: "week" },
    check: { kind: "national" },
    then: { kind: "points", points: 2.5 },
    otherwise: null,
  });
  await client.query("INSERT INTO exhibitor_setup (step) VALUES ($1)", [STEP]);
}
