// Every table. They are made on first use, and this runs each time the server starts, so a
// new column is a new line here: ALTER TABLE ... ADD COLUMN IF NOT EXISTS.

export const TABLES = `
  CREATE TABLE IF NOT EXISTS theatres (
    id INTEGER PRIMARY KEY, sno INTEGER, district TEXT, centre TEXT, theatre TEXT,
    format TEXT, type TEXT, screen_count INTEGER, capacity INTEGER, hfc_total BIGINT,
    terms TEXT, screens JSONB
  );
  CREATE TABLE IF NOT EXISTS reps (
    id TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, region TEXT, color TEXT,
    status TEXT, role_id TEXT, password_hash TEXT
  );
  ALTER TABLE reps ADD COLUMN IF NOT EXISTS last_sign_in TIMESTAMPTZ;
  -- For representatives who sign in with a password instead of a code.
  ALTER TABLE reps ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT '';
  ALTER TABLE reps ADD COLUMN IF NOT EXISTS wrong_tries INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE reps ADD COLUMN IF NOT EXISTS wrong_at TIMESTAMPTZ;
  CREATE UNIQUE INDEX IF NOT EXISTS reps_username ON reps (username) WHERE username <> '';
  -- A manager signs in on the phone app like a representative, but only looks at their theatres.
  ALTER TABLE reps ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'rep';
  -- People who sign in to the website. office_role is one of those in roles.ts; with none, they can only look.
  CREATE TABLE IF NOT EXISTS app_users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '',
    password_hash TEXT NOT NULL, created_at BIGINT NOT NULL
  );
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS office_role TEXT;
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_at BIGINT;
  ALTER TABLE app_users ADD COLUMN IF NOT EXISTS last_sign_in TIMESTAMPTZ;
  CREATE TABLE IF NOT EXISTS exhibitor_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
  CREATE TABLE IF NOT EXISTS assignments (theatre_id TEXT PRIMARY KEY, rep_id TEXT NOT NULL);
  -- A manager's theatres. Unlike a representative's, a theatre can have more than one manager.
  CREATE TABLE IF NOT EXISTS manager_theatres (rep_id TEXT NOT NULL, theatre_id TEXT NOT NULL, PRIMARY KEY (rep_id, theatre_id));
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
  -- Tickets sold on the show, by seat class. Prices include GST, and ticket_gst is the GST in them.
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS tickets JSONB NOT NULL DEFAULT '[]';
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS ticket_total NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS ticket_gst NUMERIC(14,2) NOT NULL DEFAULT 0;
  ALTER TABLE exhibitor_shows ADD COLUMN IF NOT EXISTS seats INTEGER NOT NULL DEFAULT 0;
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
  -- A representative or manager removed in the last hour, kept as they were so it can be undone.
  CREATE TABLE IF NOT EXISTS removed_reps (
    id TEXT PRIMARY KEY, person JSONB NOT NULL, theatres TEXT[] NOT NULL, sessions JSONB NOT NULL,
    removed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Who supplies the movies.
  CREATE TABLE IF NOT EXISTS exhibitor_distributors (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '', gstin TEXT NOT NULL DEFAULT '',
    pan TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS exhibitor_distributors_name ON exhibitor_distributors (lower(name));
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
  -- Bank accounts, and cash in hand. opening_balance is what it held at the start of opening_on.
  CREATE TABLE IF NOT EXISTS exhibitor_bank_accounts (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
    number TEXT NOT NULL DEFAULT '', bank TEXT NOT NULL DEFAULT '', ifsc TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '',
    opening_balance NUMERIC(16,2) NOT NULL DEFAULT 0, opening_on DATE NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- Money in, money out, or a transfer to another account. A wrong one is cancelled, never deleted.
  CREATE TABLE IF NOT EXISTS exhibitor_bank_entries (
    id TEXT PRIMARY KEY,
    account_id    TEXT NOT NULL REFERENCES exhibitor_bank_accounts (id),
    to_account_id TEXT REFERENCES exhibitor_bank_accounts (id),
    direction TEXT NOT NULL, date DATE NOT NULL, amount NUMERIC(14,2) NOT NULL,
    category TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_by TEXT,
    cancelled_at TIMESTAMPTZ, cancelled_by TEXT, cancel_reason TEXT
  );
  CREATE INDEX IF NOT EXISTS exhibitor_bank_entries_account ON exhibitor_bank_entries (account_id, date);
  CREATE INDEX IF NOT EXISTS exhibitor_bank_entries_to ON exhibitor_bank_entries (to_account_id, date);
  -- The account a theatre's show money goes into, from a day on. A null account stops it.
  CREATE TABLE IF NOT EXISTS exhibitor_theatre_accounts (
    theatre_id TEXT NOT NULL, from_on DATE NOT NULL,
    account_id TEXT REFERENCES exhibitor_bank_accounts (id),
    PRIMARY KEY (theatre_id, from_on)
  );
  CREATE TABLE IF NOT EXISTS exhibitor_bank_log (
    id BIGSERIAL PRIMARY KEY, account_id TEXT NOT NULL, what TEXT NOT NULL, who TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- The account a distributor was paid from.
  ALTER TABLE exhibitor_distributor_payments ADD COLUMN IF NOT EXISTS account_id TEXT REFERENCES exhibitor_bank_accounts (id);
  -- Who changed what about a distributor's bookings, collections and payments. Rows are only ever added.
  CREATE TABLE IF NOT EXISTS exhibitor_money_log (
    id BIGSERIAL PRIMARY KEY, distributor_id TEXT NOT NULL, what TEXT NOT NULL, who TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS exhibitor_money_log_whose ON exhibitor_money_log (distributor_id, id);
  -- Every sign-in to the website, for the admin to look back on.
  CREATE TABLE IF NOT EXISTS login_history (
    id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, ip TEXT DEFAULT '', device TEXT DEFAULT '',
    user_agent TEXT DEFAULT '', location TEXT DEFAULT '', created_at BIGINT NOT NULL
  );
`;
