import { pool } from "../db";

// Tables for the exhibitor product. Like the rest of this project they are made
// on first use; there is no migration runner. Nothing here touches the
// distributor's ticket tables (reports, movie_sheets).

const TABLES = `
  CREATE TABLE IF NOT EXISTS theatres (
    id INTEGER PRIMARY KEY, sno INTEGER, district TEXT, centre TEXT, theatre TEXT,
    format TEXT, type TEXT, screen_count INTEGER, capacity INTEGER, hfc_total BIGINT,
    terms TEXT, screens JSONB
  );
  CREATE TABLE IF NOT EXISTS reps (
    id TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, region TEXT, color TEXT,
    status TEXT, role_id TEXT, password_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS assignments (theatre_id TEXT PRIMARY KEY, rep_id TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS movies (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, release TEXT DEFAULT '',
    created_at BIGINT NOT NULL, owner_email TEXT
  );
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS owner_email TEXT;
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT '';
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS release_on DATE;
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'running';

  -- A theatre's usual canteen, parking and other prices, and its show timings.
  CREATE TABLE IF NOT EXISTS exhibitor_theatres (
    theatre_id TEXT PRIMARY KEY,
    prices     JSONB NOT NULL,
    timings    JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    updated_by TEXT
  );
  -- A movie's own prices. theatre_id '' means every theatre.
  CREATE TABLE IF NOT EXISTS exhibitor_movie_prices (
    movie_id   TEXT NOT NULL,
    theatre_id TEXT NOT NULL DEFAULT '',
    prices     JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    updated_by TEXT,
    PRIMARY KEY (movie_id, theatre_id)
  );
  -- One show on one screen. It has one movie and what the theatre earned on it.
  CREATE TABLE IF NOT EXISTS exhibitor_shows (
    id            TEXT PRIMARY KEY,
    theatre_id    TEXT NOT NULL,
    screen_id     TEXT NOT NULL,
    screen_name   TEXT NOT NULL DEFAULT '',
    date          DATE NOT NULL,
    slot_key      TEXT NOT NULL,
    movie_id      TEXT NOT NULL,
    label         TEXT NOT NULL,
    time          TEXT,
    time_reason   TEXT,
    is_extra      BOOLEAN NOT NULL DEFAULT FALSE,
    status        TEXT NOT NULL,
    canteen       JSONB NOT NULL DEFAULT '[]',
    parking       JSONB NOT NULL DEFAULT '[]',
    other         JSONB NOT NULL DEFAULT '[]',
    canteen_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    parking_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    other_total   NUMERIC(14,2) NOT NULL DEFAULT 0,
    reason        TEXT,
    note          TEXT,
    rep_id        TEXT,
    entered_by    TEXT,
    decided_by    TEXT,
    submitted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (theatre_id, screen_id, date, slot_key)
  );
  CREATE INDEX IF NOT EXISTS exhibitor_shows_movie ON exhibitor_shows (movie_id, date);
  CREATE INDEX IF NOT EXISTS exhibitor_shows_date ON exhibitor_shows (date);
  -- The rep has said every show of the day is in.
  CREATE TABLE IF NOT EXISTS exhibitor_days (
    theatre_id TEXT NOT NULL, date DATE NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL, closed_by TEXT,
    PRIMARY KEY (theatre_id, date)
  );
  -- Phone sign-in. Only hashes of the codes and tokens are kept.
  CREATE TABLE IF NOT EXISTS exhibitor_login_codes (
    id BIGSERIAL PRIMARY KEY, phone_key TEXT NOT NULL, code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS exhibitor_login_codes_phone ON exhibitor_login_codes (phone_key, created_at);
  CREATE TABLE IF NOT EXISTS exhibitor_sessions (
    token_hash TEXT PRIMARY KEY, rep_id TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

let ready: Promise<void> | null = null;

/** Makes sure the tables exist. Runs once per server; a lock keeps two servers from racing. */
export function ensureTables(): Promise<void> {
  ready ??= (async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(724011)");
      await client.query(TABLES);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  })().catch((e) => {
    ready = null; // try again on the next request
    throw e;
  });
  return ready;
}

/** A query against tables that are known to exist. */
export async function query<T = Record<string, unknown>>(sql: string, args: unknown[] = []): Promise<T[]> {
  await ensureTables();
  return (await pool.query(sql, args)).rows as T[];
}

/** Something the person using the app can put right. Its message is shown to them. */
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Checks a YYYY-MM-DD date, and that the day exists. */
export function isoDate(v: unknown): string {
  const s = String(v ?? "");
  const d = new Date(`${s}T12:00:00Z`);
  if (!DATE.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new Problem("Choose a valid date.");
  }
  return s;
}

/** Today in India, whatever time zone the server runs in. */
export const todayInIndia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date()
  );
