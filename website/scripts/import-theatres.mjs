// Adds every theatre in a centres list Excel, such as "Nizam Centers Ticket Price List.xls", to the
// database in .env.local: its screens, seats, seat classes and their ticket rates. A theatre that's
// already there, by name and place, is left as it is, so running it again adds only new ones.
//
//   npm run import-theatres -- "../Nizam Centers Ticket Price List.xls"           adds them
//   npm run import-theatres -- "../Nizam Centers Ticket Price List.xls" --check   only says what it would add
//
//   --sheet "Vrushakarma"           read that sheet instead of the newest (the last one)
//   --first-district "Hyderabad"    the district of the theatres before the first "DIST :" row
//   --region "Kurnool"              the region they're in, Telangana unless you say
//
// The Excel stays on this computer: keep it out of the repo.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const file = args.find((a, i) => !a.startsWith("--") && !["--sheet", "--first-district", "--region"].includes(args[i - 1]));
if (!file) stop('Give the Excel file: npm run import-theatres -- "path/to/file.xls"');
const check = args.includes("--check");

let TABLES, readCentresList, saveImported, warningsOf, DEFAULT_TIMINGS, REGIONS;
try {
  ({ TABLES } = await import("../src/backend/core/tables.ts"));
  ({ readCentresList, saveImported, warningsOf } = await import("../src/backend/theatre-import.ts"));
  ({ DEFAULT_TIMINGS } = await import("../src/shared/timings.ts"));
  ({ REGIONS } = await import("../src/shared/regions.ts"));
} catch (e) {
  if (e.code === "ERR_UNKNOWN_FILE_EXTENSION") stop("This needs Node 22.18 or newer.");
  throw e;
}

const region = option("--region") ?? REGIONS[0];
if (!REGIONS.includes(region)) stop(`The region is one of: ${REGIONS.join(", ")}.`);

let read;
try {
  read = readCentresList(readFileSync(file), { sheet: option("--sheet"), firstDistrict: option("--first-district") ?? "Hyderabad" });
} catch (e) {
  stop(e.code === "ENOENT" ? `There's no file at ${file}.` : `Couldn't read ${file}: ${e.message}`);
}
const { theatres, sheet, duplicates } = read;

try {
  process.loadEnvFile(here("../.env.local"));
} catch {
  stop("Copy .env.example to .env.local and fill it in first.");
}
const { DATABASE_URL } = process.env;
if (!DATABASE_URL) stop("Set DATABASE_URL in .env.local first.");
const { hostname } = new URL(DATABASE_URL);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
const db = new pg.Client({
  connectionString: DATABASE_URL.replace(/([?&])sslmode=[^&]*(&|$)/i, (_, start, end) => (end === "&" ? start : "")),
  ssl: local || /sslmode=disable/i.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
});

let result;
await db.connect();
try {
  await db.query("BEGIN");
  await db.query(TABLES);
  result = await saveImported(db, theatres, { region, timings: DEFAULT_TIMINGS, by: "import" });
  await db.query(check ? "ROLLBACK" : "COMMIT");
} catch (e) {
  await db.query("ROLLBACK").catch(() => {});
  await db.end();
  stop(e.message);
}
await db.end();
const { added, already } = result;

const warnings = warningsOf(theatres);
const count = (type) => added.filter((t) => t.type === type).length;
console.log(`Read the "${sheet}" sheet: ${theatres.length} theatres.
${check ? "Would add" : "Added"} ${added.length} (${count("multiplex")} multiplexes, ${count("single")} single screens). ${already} were already there.`);
if (duplicates.length) console.log(`\nIn the file twice, so added once: ${duplicates.join("; ")}`);
if (warnings.length) console.log(`\nCheck these:\n  ${warnings.join("\n  ")}`);
if (check) console.log("\nNothing was saved. Run it again without --check to add them.");
