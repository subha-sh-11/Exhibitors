// Puts the sample data in data.json into the database in .env.local.
//   npm run sample-data               fills an empty database
//   npm run sample-data -- --reset    clears everything first, only on this computer's database
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

let TABLES, hashPassword;
try {
  ({ TABLES } = await import("../src/backend/core/tables.ts"));
  ({ hashPassword } = await import("../src/backend/access/passwords.ts"));
} catch (e) {
  if (e.code === "ERR_UNKNOWN_FILE_EXTENSION") stop("This needs Node 22.18 or newer.");
  throw e;
}
try {
  process.loadEnvFile(here("../.env.local"));
} catch {
  stop("Copy .env.example to .env.local and fill it in first.");
}
const { DATABASE_URL, ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL || !ADMIN_PASSWORD) stop("Set DATABASE_URL and ADMIN_PASSWORD in .env.local first.");

const reset = process.argv.includes("--reset");
const { hostname } = new URL(DATABASE_URL);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
if (reset && !local) stop("--reset clears the whole database, so it only works on one on this computer.");

const data = JSON.parse(readFileSync(here("data.json"), "utf8"));
const names = Object.keys(data); // a table comes after the ones it points to

const db = new pg.Client({
  connectionString: DATABASE_URL.replace(/([?&])sslmode=[^&]*(&|$)/i, (_, start, end) => (end === "&" ? start : "")),
  ssl: local || /sslmode=disable/i.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
});
await db.connect();
try {
  await db.query("BEGIN");
  await db.query(TABLES);

  if (reset) {
    // exhibitor_setup too, so the company's theatres and terms are added again when the server next starts.
    const terms = ["exhibitor_rules", "exhibitor_rule_log", "exhibitor_rents", "exhibitor_movie_distributors", "exhibitor_setup"];
    await db.query(`TRUNCATE ${[...new Set([...names, "exhibitor_sessions", "exhibitor_login_codes", ...terms])].join(", ")}`);
  } else {
    for (const name of names) {
      const { rows } = await db.query(`SELECT 1 FROM ${name} LIMIT 1`);
      if (rows.length) {
        throw new Error(
          "This database already has data in it, so nothing was changed. Use an empty one, or clear this one with: npm run sample-data -- --reset"
        );
      }
    }
  }

  // No passwords are kept in data.json. Everyone gets the admin's password from .env.local.
  for (const person of data.managers) person.password_hash = hashPassword(ADMIN_PASSWORD);

  for (const name of names) {
    const rows = data[name];
    if (!rows.length) continue;
    const columns = Object.keys(rows[0]).join(", ");
    await db.query(
      `INSERT INTO ${name} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${name}, $1::jsonb)`,
      [JSON.stringify(rows)]
    );
  }
  await db.query("COMMIT");
} catch (e) {
  await db.query("ROLLBACK").catch(() => {});
  await db.end();
  stop(e.message);
}
await db.end();

console.log(`Sample data is in: ${data.theatres.length} theatres, ${data.movies.length} movies, ${data.exhibitor_shows.length} shows.

Sign in with the password you set as ADMIN_PASSWORD:
  Admin       ${process.env.ADMIN_EMAIL || "admin@svf.in"}, on the website and the phone app
  Managers    ${data.managers.filter((m) => m.username).map((m) => m.username).join(", ")}, on the phone app
${data.managers.filter((m) => !m.username).map((m) => m.name).join(", ")} signs in on the phone app with ${data.managers.filter((m) => !m.username).map((m) => m.phone).join(", ")} and the code it shows.`);
