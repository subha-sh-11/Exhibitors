// Every table. They are made on first use, and this runs each time the server starts, so a
// new column is a new line here: ALTER TABLE ... ADD COLUMN IF NOT EXISTS.

export const TABLES = `
  -- A database from when there were representatives: they're managers now. Nothing happens on a new one.
  DO $$
  DECLARE t TEXT;
  BEGIN
    IF to_regclass('reps') IS NOT NULL AND to_regclass('managers') IS NULL THEN
      ALTER TABLE reps RENAME TO managers;
      ALTER INDEX IF EXISTS reps_username RENAME TO managers_username;
      FOR t IN SELECT table_name FROM information_schema.columns
                WHERE table_schema = current_schema() AND column_name = 'rep_id'
                  AND table_name IN ('manager_theatres', 'exhibitor_shows', 'exhibitor_sessions') LOOP
        EXECUTE format('ALTER TABLE %I RENAME COLUMN rep_id TO manager_id', t);
      END LOOP;
      DROP TABLE IF EXISTS removed_reps;
    END IF;
  END $$;

  CREATE TABLE IF NOT EXISTS theatres (
    id INTEGER PRIMARY KEY, sno INTEGER, district TEXT, centre TEXT, theatre TEXT,
    format TEXT, type TEXT, screen_count INTEGER, capacity INTEGER, hfc_total BIGINT,
    terms TEXT, screens JSONB
  );
  -- One of the regions in src/shared/regions.ts.
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS region TEXT NOT NULL DEFAULT 'Telangana';
  -- For the daily report. mc is the maintenance charge in each ticket's price, and rent_week the theatre's rent.
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS mc NUMERIC(6,2) NOT NULL DEFAULT 5;
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS rent_week NUMERIC(14,2) NOT NULL DEFAULT 0;
  -- The cash already at the theatre when its cash book began, and the admin who typed it.
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS cash_start NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS cash_start_by TEXT NOT NULL DEFAULT '';
  -- Deleted by an admin: out of every list, but kept so its past shows still have a name and it can be brought back.
  ALTER TABLE theatres ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
  -- Managers sign in on the phone app and enter their theatres' shows.
  CREATE TABLE IF NOT EXISTS managers (
    id TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, region TEXT, color TEXT,
    status TEXT, role_id TEXT, password_hash TEXT
  );
  ALTER TABLE managers ADD COLUMN IF NOT EXISTS last_sign_in TIMESTAMPTZ;
  -- For managers who sign in with a password instead of a code.
  ALTER TABLE managers ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT '';
  ALTER TABLE managers ADD COLUMN IF NOT EXISTS wrong_tries INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE managers ADD COLUMN IF NOT EXISTS wrong_at TIMESTAMPTZ;
  ALTER TABLE managers DROP COLUMN IF EXISTS kind;
  CREATE UNIQUE INDEX IF NOT EXISTS managers_username ON managers (username) WHERE username <> '';
  -- Admins besides the owner, whose own sign-in is in .env.local.
  CREATE TABLE IF NOT EXISTS app_users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '',
    password_hash TEXT NOT NULL, created_at BIGINT NOT NULL
  );
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS office_role TEXT;
  -- Anyone from when the office had other roles can't sign in any more.
  DELETE FROM app_users WHERE office_role IS DISTINCT FROM 'admin';
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_at BIGINT;
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS last_sign_in TIMESTAMPTZ;
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS wrong_tries INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS wrong_at TIMESTAMPTZ;
  CREATE TABLE IF NOT EXISTS exhibitor_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
  -- A manager's theatres. A theatre can have more than one manager.
  CREATE TABLE IF NOT EXISTS manager_theatres (manager_id TEXT NOT NULL, theatre_id TEXT NOT NULL, PRIMARY KEY (manager_id, theatre_id));
  -- The theatres representatives had.
  DO $$ BEGIN
    IF to_regclass('assignments') IS NOT NULL THEN
      INSERT INTO manager_theatres (manager_id, theatre_id)
        SELECT rep_id, theatre_id::text FROM assignments WHERE rep_id IN (SELECT id FROM managers) ON CONFLICT DO NOTHING;
      DROP TABLE assignments;
    END IF;
  END $$;
  CREATE TABLE IF NOT EXISTS movies (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, release TEXT DEFAULT '',
    created_at BIGINT NOT NULL, owner_email TEXT
  );
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS owner_email TEXT;
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT '';
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS release_on DATE;
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'running';

  -- A theatre's usual ticket prices, and its show timings.
  CREATE TABLE IF NOT EXISTS exhibitor_theatres (
    theatre_id TEXT PRIMARY KEY,
    prices     JSONB NOT NULL,
    timings    JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    updated_by TEXT
  );
  -- What the theatre charges to park each kind of vehicle. Empty uses the usual rates (shared/lines.ts).
  ALTER TABLE exhibitor_theatres ADD COLUMN IF NOT EXISTS parking JSONB;
  -- A movie's own ticket prices. theatre_id '' means every theatre.
  CREATE TABLE IF NOT EXISTS exhibitor_movie_prices (
    movie_id   TEXT NOT NULL,
    theatre_id TEXT NOT NULL DEFAULT '',
    prices     JSONB NOT NULL,
    updated_at BIGINT NOT NULL,
    updated_by TEXT,
    PRIMARY KEY (movie_id, theatre_id)
  );
  -- One show on one screen. It has one movie and what the theatre earned on it: canteen, parking and other income
  -- are one amount each. manager_id is empty when an admin entered it.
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
    canteen_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    parking_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    other_total   NUMERIC(14,2) NOT NULL DEFAULT 0,
    reason        TEXT,
    note          TEXT,
    manager_id    TEXT,
    entered_by    TEXT,
    decided_by    TEXT,
    submitted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (theatre_id, screen_id, date, slot_key)
  );
  -- Tickets sold on the show, by seat class. Prices include GST, and ticket_gst is the GST in them.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS tickets JSONB NOT NULL DEFAULT '[]';
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS ticket_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS ticket_gst NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS seats INTEGER NOT NULL DEFAULT 0;
  -- A 3D show's tickets all carry 18% GST. mc is the maintenance charge per ticket when it was entered.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS is_3d BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS mc NUMERIC(6,2) NOT NULL DEFAULT 0;
  -- What the distributor's share is worked out on. Shows from before there was a maintenance charge had none.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS ticket_nett NUMERIC(14,2);
  UPDATE exhibitor_shows SET ticket_nett = ticket_total - ticket_gst WHERE ticket_nett IS NULL;
  -- How much of all the show collected was paid online, so it never was cash at the theatre.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS online_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  -- What was parked, with each one's rate. Empty when parking was entered as one total.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS vehicles JSONB NOT NULL DEFAULT '[]';
  -- Where that came in: swiping machines, Viben, and Zomato (District). What's left of online_total is other online payments.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS edc_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS viben_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS zomato_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  CREATE INDEX IF NOT EXISTS exhibitor_shows_movie ON exhibitor_shows (movie_id, date);
  CREATE INDEX IF NOT EXISTS exhibitor_shows_date ON exhibitor_shows (date);
  -- The manager has said every show of the day is in.
  CREATE TABLE IF NOT EXISTS exhibitor_days (
    theatre_id TEXT NOT NULL, date DATE NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL, closed_by TEXT,
    PRIMARY KEY (theatre_id, date)
  );
  -- Cash that went out of a theatre, for its cash book. A row is never changed: removing one marks it, and a
  -- corrected one is marked too, with the row that took its place. manager_id is empty when an admin entered it.
  CREATE TABLE IF NOT EXISTS exhibitor_money_out (
    id TEXT PRIMARY KEY, theatre_id TEXT NOT NULL, date DATE NOT NULL,
    amount NUMERIC(14,2) NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
    manager_id TEXT, entered_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ, removed_by TEXT, replaced_by TEXT
  );
  CREATE INDEX IF NOT EXISTS exhibitor_money_out_where ON exhibitor_money_out (theatre_id, date);
  -- Phone sign-in. Only hashes of the codes and tokens are kept.
  CREATE TABLE IF NOT EXISTS exhibitor_login_codes (
    id BIGSERIAL PRIMARY KEY, phone_key TEXT NOT NULL, code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS exhibitor_login_codes_phone ON exhibitor_login_codes (phone_key, created_at);
  CREATE TABLE IF NOT EXISTS exhibitor_sessions (
    token_hash TEXT PRIMARY KEY, manager_id TEXT,
    expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- A phone is signed in as a manager, or as an admin.
  ALTER TABLE exhibitor_sessions ALTER COLUMN manager_id DROP NOT NULL;
  ALTER TABLE exhibitor_sessions ADD COLUMN IF NOT EXISTS admin_email TEXT;
  ALTER TABLE exhibitor_sessions ADD COLUMN IF NOT EXISTS owner_key TEXT;
  -- A manager removed in the last hour, kept as they were so it can be undone.
  CREATE TABLE IF NOT EXISTS removed_managers (
    id TEXT PRIMARY KEY, person JSONB NOT NULL, theatres TEXT[] NOT NULL, sessions JSONB NOT NULL,
    removed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- The canteen book: each theatre's canteen stock, item by item. It is kept apart: nothing about shows, the cash
  -- book or the reports reads these tables. The canteen reads only the tickets sold, for what each person spent.
  -- An item the canteen keeps, with what one sells for. Removing one keeps it, for the days it was on.
  CREATE TABLE IF NOT EXISTS exhibitor_canteen_items (
    id TEXT PRIMARY KEY, theatre_id TEXT NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'pcs',
    price NUMERIC(14,2) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), removed_at TIMESTAMPTZ
  );
  CREATE UNIQUE INDEX IF NOT EXISTS exhibitor_canteen_items_name ON exhibitor_canteen_items (theatre_id, lower(name)) WHERE removed_at IS NULL;
  -- stock, fresh (dumped if it isn't sold that day) or raw (used up by what's made from it). made_from is the raw
  -- item it's made from, and makes how many one of that makes, such as 8.5 popcorns from a kg of maize.
  ALTER TABLE exhibitor_canteen_items ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'stock';
  ALTER TABLE exhibitor_canteen_items ADD COLUMN IF NOT EXISTS made_from TEXT;
  ALTER TABLE exhibitor_canteen_items ADD COLUMN IF NOT EXISTS makes NUMERIC(10,2);
  ALTER TABLE exhibitor_canteen_items ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0;
  -- One item on one day. opening is kept only when it isn't the day before's closing, and counted only when the
  -- count wasn't what the stock should be. price is what one sold for that day.
  CREATE TABLE IF NOT EXISTS exhibitor_canteen_stock (
    theatre_id TEXT NOT NULL, date DATE NOT NULL, item_id TEXT NOT NULL,
    opening NUMERIC(12,2), sold NUMERIC(12,2) NOT NULL DEFAULT 0, wasted NUMERIC(12,2) NOT NULL DEFAULT 0,
    counted NUMERIC(12,2), price NUMERIC(14,2) NOT NULL DEFAULT 0,
    saved_by TEXT NOT NULL, saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (theatre_id, date, item_id)
  );
  -- received is what came in, for a day with no purchase entered for the item. The rest is how the item was on the
  -- day it was saved, so changing the item later leaves its old days alone.
  ALTER TABLE exhibitor_canteen_stock ADD COLUMN IF NOT EXISTS received NUMERIC(12,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_canteen_stock ADD COLUMN IF NOT EXISTS fresh BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE exhibitor_canteen_stock ADD COLUMN IF NOT EXISTS made_from TEXT;
  ALTER TABLE exhibitor_canteen_stock ADD COLUMN IF NOT EXISTS makes NUMERIC(10,2);
  -- What the canteen bought: how many, what was paid for them all, and anything to say about it.
  CREATE TABLE IF NOT EXISTS exhibitor_canteen_purchases (
    id TEXT PRIMARY KEY, theatre_id TEXT NOT NULL, date DATE NOT NULL, item_id TEXT NOT NULL,
    qty NUMERIC(12,2) NOT NULL, amount NUMERIC(14,2) NOT NULL, note TEXT NOT NULL DEFAULT '',
    entered_by TEXT NOT NULL, manager_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS exhibitor_canteen_purchases_where ON exhibitor_canteen_purchases (theatre_id, date);

  -- Who supplies the movies.
  CREATE TABLE IF NOT EXISTS exhibitor_distributors (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '', gstin TEXT NOT NULL DEFAULT '',
    pan TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- Deleted, as a theatre is. Only the ones still listed need a name of their own.
  ALTER TABLE exhibitor_distributors ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
  DROP INDEX IF EXISTS exhibitor_distributors_name;
  CREATE UNIQUE INDEX IF NOT EXISTS exhibitor_distributors_listed_name ON exhibitor_distributors (lower(name)) WHERE removed_at IS NULL;
  -- A distributor's movie at one theatre, between two dates, on agreed terms (see deals.ts).
  CREATE TABLE IF NOT EXISTS exhibitor_bookings (
    id TEXT PRIMARY KEY,
    distributor_id TEXT NOT NULL REFERENCES exhibitor_distributors (id),
    movie_id   TEXT NOT NULL REFERENCES movies (id),
    theatre_id TEXT NOT NULL,
    starts_on  DATE NOT NULL,
    ends_on    DATE,
    terms      JSONB NOT NULL,
    note       TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_by TEXT
  );
  CREATE INDEX IF NOT EXISTS exhibitor_bookings_movie ON exhibitor_bookings (movie_id, theatre_id);
  CREATE INDEX IF NOT EXISTS exhibitor_bookings_distributor ON exhibitor_bookings (distributor_id);
  -- The office's own figure for a booking's day, such as from the DCR. It replaces what the shows add up to.
  CREATE TABLE IF NOT EXISTS exhibitor_collections (
    booking_id TEXT NOT NULL REFERENCES exhibitor_bookings (id), date DATE NOT NULL,
    gross NUMERIC(14,2) NOT NULL, gst NUMERIC(14,2) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_by TEXT,
    PRIMARY KEY (booking_id, date)
  );
  -- Money paid to a distributor, or paid back by one. A wrong one is cancelled, never deleted.
  CREATE TABLE IF NOT EXISTS exhibitor_distributor_payments (
    id TEXT PRIMARY KEY,
    distributor_id TEXT NOT NULL REFERENCES exhibitor_distributors (id),
    booking_id TEXT REFERENCES exhibitor_bookings (id),
    direction  TEXT NOT NULL,
    date       DATE NOT NULL,
    amount     NUMERIC(14,2) NOT NULL, tds NUMERIC(14,2) NOT NULL DEFAULT 0,
    mode       TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_by TEXT,
    cancelled_at TIMESTAMPTZ, cancelled_by TEXT, cancel_reason TEXT
  );
  CREATE INDEX IF NOT EXISTS exhibitor_distributor_payments_whose ON exhibitor_distributor_payments (distributor_id, date);
  -- Who changed what about a distributor's bookings, collections and payments. Rows are only ever added.
  CREATE TABLE IF NOT EXISTS exhibitor_money_log (
    id BIGSERIAL PRIMARY KEY, distributor_id TEXT NOT NULL, what TEXT NOT NULL, who TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS exhibitor_money_log_whose ON exhibitor_money_log (distributor_id, id);
  -- Every sign-in by an admin, to look back on.
  CREATE TABLE IF NOT EXISTS login_history (
    id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, ip TEXT DEFAULT '', device TEXT DEFAULT '',
    user_agent TEXT DEFAULT '', location TEXT DEFAULT '', created_at BIGINT NOT NULL
  );
  -- Sharing with distributors (src/shared/terms.ts and sharing.ts). A rule the office wrote on the Terms page.
  CREATE TABLE IF NOT EXISTS exhibitor_rules (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, rule JSONB NOT NULL,
    starts_on DATE NOT NULL, ends_on DATE,
    created_at BIGINT NOT NULL, created_by TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL, updated_by TEXT NOT NULL DEFAULT ''
  );
  -- Who changed which rule or rent. Rows are only ever added.
  CREATE TABLE IF NOT EXISTS exhibitor_rule_log (
    id BIGSERIAL PRIMARY KEY, rule_id TEXT NOT NULL DEFAULT '', what TEXT NOT NULL, who TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- A screen's rent for one block of shows. distributor_id '' is the rent from any distributor.
  CREATE TABLE IF NOT EXISTS exhibitor_rents (
    theatre_id TEXT NOT NULL, screen_id TEXT NOT NULL, distributor_id TEXT NOT NULL DEFAULT '', amount NUMERIC(14,2) NOT NULL,
    PRIMARY KEY (screen_id, distributor_id)
  );
  -- A movie's distributor in a region, or at one theatre (region '') when it differs there.
  CREATE TABLE IF NOT EXISTS exhibitor_movie_distributors (
    movie_id TEXT NOT NULL REFERENCES movies (id), region TEXT NOT NULL DEFAULT '', theatre_id TEXT NOT NULL DEFAULT '',
    distributor_id TEXT NOT NULL REFERENCES exhibitor_distributors (id),
    PRIMARY KEY (movie_id, region, theatre_id)
  );
  -- What the rules ask about a movie and a distributor.
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS is_rerelease BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS is_dubbed BOOLEAN NOT NULL DEFAULT FALSE;
  -- The day its India-wide collection passed the mark some terms name. Null until it does.
  ALTER TABLE movies ADD COLUMN IF NOT EXISTS national_from DATE;
  ALTER TABLE exhibitor_distributors ADD COLUMN IF NOT EXISTS is_national BOOLEAN NOT NULL DEFAULT FALSE;
  -- One-time setup steps already done here, such as adding the company's theatres (company-theatres.ts).
  CREATE TABLE IF NOT EXISTS exhibitor_setup (step TEXT PRIMARY KEY, done_at TIMESTAMPTZ NOT NULL DEFAULT now());
`;
