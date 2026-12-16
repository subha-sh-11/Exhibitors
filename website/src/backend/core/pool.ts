import { Pool } from "pg";

// Reuse a single pool across hot reloads in dev, until DATABASE_URL changes in .env.local.
const globalForPg = globalThis as unknown as { pgPool?: Pool; pgUrl?: string };

// Strip `sslmode` from the URL — we set ssl ourselves below, and leaving the
// param in makes pg-connection-string emit a noisy Node "SECURITY WARNING"
// (which Next surfaces as a blocking dev error overlay).
function cleanConnString(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/([?&])sslmode=[^&]*(&|$)/i, (_m, p1, p2) =>
    p2 === "&" ? p1 : ""
  );
}

// A hosted database needs SSL; one on this computer usually has none.
function sslFor(url: string | undefined) {
  if (!url || /[?&]sslmode=disable/i.test(url)) return false;
  if (/[?&]sslmode=/i.test(url)) return { rejectUnauthorized: false };
  return /@(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(url) ? false : { rejectUnauthorized: false };
}

const reusable = globalForPg.pgUrl === process.env.DATABASE_URL ? globalForPg.pgPool : undefined;

export const pool =
  reusable ??
  new Pool({
    connectionString: cleanConnString(process.env.DATABASE_URL),
    ssl: sslFor(process.env.DATABASE_URL),
    max: 5,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
  globalForPg.pgUrl = process.env.DATABASE_URL;
}
