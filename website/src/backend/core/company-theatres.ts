import type { PoolClient } from "pg";

// The company's own theatres and screens, from "theatre_screen_wise_list_updated.docx", the final list.
// Every database gets them once, the first time the server starts (see db.ts). Names are as the list
// spells them; seats aren't in it, so company-seats.ts
// adds those it can. Districts and ticket rates the admin adds on the Theatres page.

type State = "AP" | "TG";
type CompanyTheatre = { state: State; name: string; centre: string; screens: string[]; multiplex?: true };

const numbered = (n: number) => Array.from({ length: n }, (_, i) => `Screen ${i + 1}`);

export const COMPANY_THEATRES: CompanyTheatre[] = [
  { state: "AP", name: "SVC Cinemas", centre: "Kurnool", screens: numbered(4), multiplex: true },
  { state: "AP", name: "Ranjani", centre: "Vizianagaram", screens: numbered(2) },
  { state: "AP", name: "TBR", centre: "Parvathipuram", screens: numbered(2) },
  { state: "AP", name: "Parthi Sai / Shirdi Sai", centre: "Anakapalli", screens: ["Parthi Sai", "Shirdi Sai"] },
  { state: "AP", name: "Ramalaxmana", centre: "Srikakulam", screens: numbered(1) },
  { state: "AP", name: "Apsara", centre: "Rajam", screens: numbered(1) },
  { state: "AP", name: "Vaibhav / Vamshi / Vishnu", centre: "Cheepurupalli", screens: ["Vaibhav", "Vamshi", "Vishnu"] },
  { state: "AP", name: "Likitha", centre: "Sriharipuram", screens: numbered(1) },
  { state: "AP", name: "Seetharamaya", centre: "Prawada", screens: numbered(1) },
  { state: "AP", name: "Sita / Tulasi Chitra", centre: "Yellamanchili", screens: ["Sita", "Tulasi Chitra"] },
  { state: "AP", name: "Twins Theatre", centre: "Rajam", screens: numbered(2) },
  { state: "AP", name: "TBR", centre: "Bobbili", screens: numbered(2) },
  { state: "AP", name: "Sri Laxmi", centre: "Payakaraopet", screens: numbered(1) },
  { state: "AP", name: "TBR", centre: "Ramabadrapuram", screens: numbered(1) },
  { state: "AP", name: "MVR Mall", centre: "Eluru", screens: numbered(4), multiplex: true },
  { state: "AP", name: "Sree Leela Mahal", centre: "Vizianagaram", screens: numbered(1) },
  { state: "TG", name: "Lalithamahal", centre: "Nizamabad", screens: numbered(1) },
  { state: "TG", name: "Shiva Shakthi", centre: "Kapra", screens: numbered(1) },
  { state: "TG", name: "SuryakalaMandir", centre: "Mahaboobabad", screens: numbered(1) },
  { state: "TG", name: "Eeshwar", centre: "Attapur", screens: numbered(1) },
  { state: "TG", name: "Sri Laxmi", centre: "Karmanghat", screens: numbered(1) },
  { state: "TG", name: "Poorna", centre: "Kothagudem", screens: numbered(1) },
  { state: "TG", name: "Ramakrishna", centre: "Shadnagar", screens: numbered(1) },
  { state: "TG", name: "Natraj", centre: "Nalgonda", screens: numbered(1) },
  { state: "TG", name: "Gemini", centre: "mncl", screens: numbered(3), multiplex: true },
  { state: "TG", name: "Vijaya", centre: "Nizamabad", screens: numbered(1) },
  { state: "TG", name: "SVC Venkateshwara", centre: "Gadwal", screens: numbered(3), multiplex: true },
  { state: "TG", name: "Sri Tirumala", centre: "Thandur", screens: numbered(1) },
  { state: "TG", name: "Maheshwari", centre: "Adhilabad", screens: numbered(1) },
  { state: "TG", name: "YADAGIRI", centre: "SANTHOSH NAGAR", screens: numbered(1) },
  { state: "TG", name: "Tirumala", centre: "Khammam", screens: numbered(1) },
  { state: "TG", name: "Vitross", centre: "Miryalaguda", screens: numbered(1) },
  { state: "TG", name: "Devi 70MM", centre: "RTC Cross Road", screens: numbered(1) },
  { state: "TG", name: "Sudharshan", centre: "RTC Cross Road", screens: numbered(1) },
  { state: "TG", name: "Mamatha Theatre", centre: "Karimnagar", screens: numbered(1) },
];

/** The region it goes in (src/shared/regions.ts): Kurnool and Eluru have their own; the rest go by state. */
export const regionOf = (t: CompanyTheatre) =>
  t.state === "TG" ? "Telangana" : t.centre === "Kurnool" ? "Kurnool" : t.centre === "Eluru" ? "Eluru" : "Andhra Pradesh";

const STEP = "company-theatres";

/**
 * Adds the list's theatres, once per database. One already there by name and place, even a deleted
 * one, is left alone, and once this has run it never runs again, so a theatre the admin deletes stays
 * deleted. Prices and timings aren't saved, so each starts from the starter list as a new theatre does.
 */
export async function addCompanyTheatres(client: PoolClient): Promise<void> {
  const done = await client.query("SELECT 1 FROM exhibitor_setup WHERE step = $1", [STEP]);
  if (done.rows.length) return;

  const key = (name: string, centre: string) => `${name}|${centre}`.toLowerCase().replace(/\s+/g, " ").trim();
  const { rows: have } = await client.query<{ theatre: string | null; centre: string | null }>("SELECT theatre, centre FROM theatres");
  const known = new Set(have.map((r) => key(r.theatre ?? "", r.centre ?? "")));
  const { rows: top } = await client.query<{ id: string }>("SELECT COALESCE(MAX(id), 0) AS id FROM theatres");
  let next = Number(top[0].id);

  for (const [i, t] of COMPANY_THEATRES.entries()) {
    if (known.has(key(t.name, t.centre))) continue;
    const id = (next += 1);
    const screens = t.screens.map((name, n) => ({ id: `${id}-s${n + 1}`, name, format: null, hfa: 0, hfc: null, slabs: [] }));
    await client.query(
      `INSERT INTO theatres (id, sno, district, centre, theatre, type, screen_count, capacity, hfc_total, screens, region)
       VALUES ($1, $2, '', $3, $4, $5, $6, 0, 0, $7, $8)`,
      [id, i + 1, t.centre, t.name, t.multiplex ? "multiplex" : "single", screens.length, JSON.stringify(screens), regionOf(t)]
    );
  }
  await client.query("INSERT INTO exhibitor_setup (step) VALUES ($1)", [STEP]);
}
