import type { PoolClient } from "pg";

// Seats in the company's screens, from the H.F.A column of "Nizam Centers Ticket Price List.xls", its newest
// sheet (Vrushakarma). `row` is the row there, to check against. The list is only Telangana's, so the Andhra
// Pradesh theatres aren't in it: an admin types their seats on the Theatres page.

type Seats = { name: string; centre: string; row: number; seats: number[] };

export const COMPANY_SEATS: Seats[] = [
  { name: "Lalithamahal", centre: "Nizamabad", row: 601, seats: [850] },
  { name: "Shiva Shakthi", centre: "Kapra", row: 455, seats: [402] },
  { name: "SuryakalaMandir", centre: "Mahaboobabad", row: 503, seats: [696] },
  { name: "Eeshwar", centre: "Attapur", row: 458, seats: [842] },
  { name: "Sri Laxmi", centre: "Karmanghat", row: 310, seats: [626] },
  { name: "Poorna", centre: "Kothagudem", row: 542, seats: [544] },
  { name: "Ramakrishna", centre: "Shadnagar", row: 621, seats: [451] },
  { name: "Natraj", centre: "Nalgonda", row: 655, seats: [603] },
  { name: "Gemini", centre: "mncl", row: 407, seats: [455, 244, 70] },
  { name: "Vijaya", centre: "Nizamabad", row: 600, seats: [621] },
  { name: "SVC Venkateshwara", centre: "Gadwal", row: 378, seats: [477, 286, 206] },
  { name: "Sri Tirumala", centre: "Thandur", row: 730, seats: [624] },
  { name: "Maheshwari", centre: "Adhilabad", row: 690, seats: [688] },
  { name: "YADAGIRI", centre: "SANTHOSH NAGAR", row: 485, seats: [768] },
  { name: "Tirumala", centre: "Khammam", row: 535, seats: [714] },
  // The price list has four screens here (151, 185, 185, 98) and the company's own list has one, so only the first is used.
  { name: "Vitross", centre: "Miryalaguda", row: 388, seats: [151] },
  { name: "Devi 70MM", centre: "RTC Cross Road", row: 433, seats: [1237] },
  { name: "Sudharshan", centre: "RTC Cross Road", row: 432, seats: [1216] },
  { name: "Mamatha Theatre", centre: "Karimnagar", row: 570, seats: [693] },
];

const STEP = "company-seats";

/** Gives past shows of a theatre their screen's seats, where the seats weren't known when they were entered. */
export const FILL_SHOW_SEATS = `UPDATE exhibitor_shows s SET seats = (x ->> 'hfa')::int
  FROM theatres t CROSS JOIN LATERAL jsonb_array_elements(t.screens) x
  WHERE t.id::text = $1 AND s.theatre_id = t.id::text AND s.screen_id = x ->> 'id' AND s.seats = 0 AND COALESCE((x ->> 'hfa')::int, 0) > 0`;

/** Fills in the seats, once per database. A screen whose seats an admin has already typed keeps them. */
export async function addCompanySeats(client: PoolClient): Promise<void> {
  const done = await client.query("SELECT 1 FROM exhibitor_setup WHERE step = $1", [STEP]);
  if (done.rows.length) return;
  for (const t of COMPANY_SEATS) {
    const { rows } = await client.query<{ id: string; screens: { hfa?: number | string | null }[] | null }>(
      "SELECT id::text AS id, screens FROM theatres WHERE lower(theatre) = lower($1) AND lower(centre) = lower($2)",
      [t.name, t.centre]
    );
    for (const { id, screens } of rows) {
      const filled = (screens ?? []).map((s, i) => (Number(s.hfa) || !t.seats[i] ? s : { ...s, hfa: t.seats[i] }));
      const capacity = filled.reduce((n, s) => n + (Number(s.hfa) || 0), 0);
      await client.query("UPDATE theatres SET screens = $2, capacity = $3 WHERE id::text = $1", [id, JSON.stringify(filled), capacity]);
      await client.query(FILL_SHOW_SEATS, [id]);
    }
  }
  await client.query("INSERT INTO exhibitor_setup (step) VALUES ($1)", [STEP]);
}
