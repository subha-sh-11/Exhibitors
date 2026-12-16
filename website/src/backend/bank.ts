import crypto from "crypto";
import type { PoolClient } from "pg";
import { todayInIndia } from "@/backend/core/days";
import { changeMoney, query } from "@/backend/core/db";
import { isoDate, readMoney, words } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { BANK_TYPES, MONEY_IN, MONEY_OUT, type BankType } from "@/shared/bank-kinds";
import { round2 } from "@/shared/money";

// Bank accounts and cash in hand.
//
// A balance is never stored. It's the opening balance plus everything since the opening day, so a
// corrected show or a cancelled payment puts every later balance right by itself. Each day opens
// with what the day before closed at.

export type BankAccount = {
  id: string;
  name: string;
  type: BankType;
  number: string;
  bank: string;
  ifsc: string;
  holder: string;
  /** What it held at the start of openingOn. */
  openingBalance: number;
  openingOn: string;
  /** Switched off, no new money can be recorded on it. */
  active: boolean;
};
export type Flow = { opening: number; moneyIn: number; moneyOut: number; closing: number };

/** entry: typed on the bank page. payment: a distributor's. show: a show's collection, as the app sent it. */
export type BankRow = {
  id: string;
  kind: "entry" | "transfer" | "payment" | "show";
  title: string;
  details: string;
  reference: string;
  moneyIn: number;
  moneyOut: number;
  balance: number;
};
export type BankDay = Flow & { date: string; rows: BankRow[] };

const COLUMNS = `a.id, a.name, a.type, a.number, a.bank, a.ifsc, a.holder, a.opening_balance, a.opening_on::text AS opening_on, a.active`;
type Row = Omit<BankAccount, "openingBalance" | "openingOn"> & { opening_balance: string; opening_on: string };
const accountOf = ({ opening_balance, opening_on, ...r }: Row): BankAccount => ({
  ...r,
  openingBalance: Number(opening_balance),
  openingOn: opening_on,
});

// Every movement on every account, from its opening day on. A transfer is two: out of one, into the other.
const MOVES = `moves AS (
  SELECT x.* FROM (
    SELECT e.account_id, e.date, e.created_at AS at, CASE WHEN e.direction = 'transfer' THEN 'transfer' ELSE 'entry' END AS kind, e.id,
           CASE WHEN e.direction = 'transfer' THEN 'Transfer to ' || o.name ELSE e.category END AS title, e.details, e.reference,
           CASE WHEN e.direction = 'in' THEN e.amount ELSE 0 END AS money_in,
           CASE WHEN e.direction = 'in' THEN 0 ELSE e.amount END AS money_out
      FROM exhibitor_bank_entries e LEFT JOIN exhibitor_bank_accounts o ON o.id = e.to_account_id
     WHERE e.cancelled_at IS NULL
    UNION ALL
    SELECT e.to_account_id, e.date, e.created_at, 'transfer', e.id, 'Transfer from ' || o.name, e.details, e.reference, e.amount, 0
      FROM exhibitor_bank_entries e JOIN exhibitor_bank_accounts o ON o.id = e.account_id
     WHERE e.direction = 'transfer' AND e.cancelled_at IS NULL
    UNION ALL
    SELECT p.account_id, p.date, p.created_at, 'payment', p.id,
           CASE WHEN p.direction = 'paid' THEN 'Film hire paid to ' ELSE 'Paid back by ' END || d.name, concat_ws(', ', p.mode, NULLIF(p.note, '')),
           p.reference, CASE WHEN p.direction = 'paid' THEN 0 ELSE p.amount END, CASE WHEN p.direction = 'paid' THEN p.amount ELSE 0 END
      FROM exhibitor_distributor_payments p JOIN exhibitor_distributors d ON d.id = p.distributor_id
     WHERE p.account_id IS NOT NULL AND p.amount > 0 AND p.cancelled_at IS NULL
    UNION ALL
    SELECT w.account_id, s.date, s.submitted_at, 'show', s.id, concat_ws(', ', t.theatre, s.screen_name, s.label), COALESCE(m.name, ''), '',
           s.ticket_total + s.canteen_total + s.parking_total + s.other_total, 0
      FROM exhibitor_shows s
      JOIN LATERAL (SELECT account_id FROM exhibitor_theatre_accounts ta
                     WHERE ta.theatre_id = s.theatre_id AND ta.from_on <= s.date ORDER BY ta.from_on DESC LIMIT 1) w ON w.account_id IS NOT NULL
      LEFT JOIN theatres t ON t.id::text = s.theatre_id LEFT JOIN movies m ON m.id = s.movie_id
     WHERE s.reason IS NULL AND s.ticket_total + s.canteen_total + s.parking_total + s.other_total > 0
  ) x JOIN exhibitor_bank_accounts own ON own.id = x.account_id AND x.date >= own.opening_on
)`;

/** Every account with today's opening, what has come and gone, and what it holds now. */
export async function listAccounts() {
  const today = todayInIndia();
  const [rows, theatres] = await Promise.all([
    query<Row & { before: string; today_in: string; today_out: string }>(
      `WITH ${MOVES}
       SELECT ${COLUMNS},
              COALESCE(SUM(v.money_in - v.money_out) FILTER (WHERE v.date < $1), 0) AS before,
              COALESCE(SUM(v.money_in) FILTER (WHERE v.date = $1), 0) AS today_in,
              COALESCE(SUM(v.money_out) FILTER (WHERE v.date = $1), 0) AS today_out
         FROM exhibitor_bank_accounts a LEFT JOIN moves v ON v.account_id = a.id AND v.date <= $1
        GROUP BY a.id ORDER BY a.active DESC, (a.type = 'cash'), lower(a.name)`,
      [today]
    ),
    theatreAccounts(),
  ]);
  return rows.map(({ before, today_in, today_out, ...r }) => {
    const account = accountOf(r);
    const opening = round2(account.openingBalance + Number(before));
    const [moneyIn, moneyOut] = [Number(today_in), Number(today_out)];
    return {
      ...account,
      today: { opening, moneyIn, moneyOut, closing: round2(opening + moneyIn - moneyOut) } satisfies Flow,
      theatres: theatres.filter((t) => t.accountId === r.id).map((t) => t.name),
    };
  });
}
export type AccountRow = Awaited<ReturnType<typeof listAccounts>>[number];

/** Each theatre with the account its show money goes into now, if any. */
async function theatreAccounts() {
  const rows = await query<{ id: string; name: string | null; centre: string | null; account_id: string | null; account: string | null }>(
    `SELECT t.id::text AS id, t.theatre AS name, t.centre, w.account_id, a.name AS account
       FROM theatres t
       LEFT JOIN LATERAL (SELECT account_id FROM exhibitor_theatre_accounts ta WHERE ta.theatre_id = t.id::text ORDER BY ta.from_on DESC LIMIT 1) w ON TRUE
       LEFT JOIN exhibitor_bank_accounts a ON a.id = w.account_id
      ORDER BY t.theatre, t.id`
  );
  return rows.map((r) => ({ id: r.id, name: r.name ?? "", place: r.centre ?? "", accountId: r.account_id, accountName: r.account ?? "" }));
}
export type TheatreAccount = Awaited<ReturnType<typeof theatreAccounts>>[number];

async function findAccount(id: string): Promise<BankAccount> {
  const [row] = await query<Row>(`SELECT ${COLUMNS} FROM exhibitor_bank_accounts a WHERE a.id = $1`, [id]);
  if (!row) throw new Problem("That account doesn't exist.", 404);
  return accountOf(row);
}

/** One account between two days: the opening, each day with its own opening and closing, and the closing. */
export async function getStatement(id: string, asked: { from?: string; to?: string }) {
  const account = await findAccount(id);
  const today = todayInIndia();
  const to = asked.to && isoDate(asked.to) < today ? asked.to : today;
  const monthStart = `${to.slice(0, 8)}01`;
  let from = asked.from ? isoDate(asked.from) : monthStart;
  if (from > to) throw new Problem("The first day can't be after the last day.");
  if (to < account.openingOn) throw new Problem(`${account.name} starts on ${account.openingOn}. Choose a later day.`);
  // There's nothing to show from before the account's opening day.
  if (from < account.openingOn) from = account.openingOn;
  const [sums, moves, theatres, cancelled, log] = await Promise.all([
    query<{ before: string }>(`WITH ${MOVES} SELECT COALESCE(SUM(money_in - money_out), 0) AS before FROM moves WHERE account_id = $1 AND date < $2`, [id, from]),
    query<{ day: string; id: string; kind: BankRow["kind"]; title: string; details: string; reference: string; money_in: string; money_out: string }>(
      `WITH ${MOVES} SELECT date::text AS day, id, kind, title, details, reference, money_in, money_out
         FROM moves WHERE account_id = $1 AND date >= $2 AND date <= $3 ORDER BY date, at, id`,
      [id, from, to]
    ),
    theatreAccounts(),
    query<{ id: string; day: string; amount: string; category: string; reason: string | null; who: string | null }>(
      `SELECT id, date::text AS day, amount, CASE WHEN direction = 'transfer' THEN 'Transfer' ELSE category END AS category, cancel_reason AS reason, cancelled_by AS who
         FROM exhibitor_bank_entries WHERE (account_id = $1 OR to_account_id = $1) AND cancelled_at IS NOT NULL ORDER BY cancelled_at DESC LIMIT 50`,
      [id]
    ),
    query<{ id: string; what: string; who: string; at: Date }>(
      "SELECT l.id::text AS id, l.what, l.who, l.at FROM exhibitor_bank_log l WHERE l.account_id = $1 ORDER BY l.id DESC LIMIT 100",
      [id]
    ),
  ]);

  const opening = round2(account.openingBalance + Number(sums[0].before));
  let balance = opening;
  const days: BankDay[] = [];
  for (const m of moves) {
    let day = days[days.length - 1];
    if (day?.date !== m.day) days.push((day = { date: m.day, opening: balance, moneyIn: 0, moneyOut: 0, closing: balance, rows: [] }));
    const [moneyIn, moneyOut] = [Number(m.money_in), Number(m.money_out)];
    balance = round2(balance + moneyIn - moneyOut);
    day.moneyIn = round2(day.moneyIn + moneyIn);
    day.moneyOut = round2(day.moneyOut + moneyOut);
    day.closing = balance;
    day.rows.push({ id: m.id, kind: m.kind, title: m.title, details: m.details, reference: m.reference, moneyIn, moneyOut, balance });
  }
  const sum = (key: "moneyIn" | "moneyOut") => round2(days.reduce((n, d) => n + d[key], 0));
  return {
    account,
    from,
    to,
    total: { opening, moneyIn: sum("moneyIn"), moneyOut: sum("moneyOut"), closing: balance } satisfies Flow,
    /** Newest first. A day with no money in or out isn't listed: it closed where it opened. */
    days: days.reverse(),
    theatres,
    cancelled: cancelled.map((c) => ({ id: c.id, date: c.day, amount: Number(c.amount), category: c.category, reason: c.reason ?? "", by: c.who ?? "" })),
    log: log.map((l) => ({ ...l, at: l.at.toISOString() })),
  };
}
export type Statement = Awaited<ReturnType<typeof getStatement>>;

const logBank = (client: PoolClient, accountId: string, what: string, who: string) =>
  client.query("INSERT INTO exhibitor_bank_log (account_id, what, who) VALUES ($1,$2,$3)", [accountId, what, who]);

/** An account money can be recorded on for this day. */
export async function checkAccount(client: PoolClient, id: string, date: string): Promise<{ id: string; name: string }> {
  const { rows } = await client.query<{ id: string; name: string; active: boolean; opening_on: string }>(
    "SELECT id, name, active, opening_on::text AS opening_on FROM exhibitor_bank_accounts WHERE id = $1",
    [id]
  );
  const a = rows[0];
  if (!a) throw new Problem("Choose an account.");
  if (!a.active) throw new Problem(`${a.name} is switched off. Switch it on first.`);
  if (date < a.opening_on) throw new Problem(`${a.name} starts on ${a.opening_on}. Its opening balance already covers anything before that.`);
  return a;
}

/** An opening balance can be below zero, such as an overdraft already in use. */
function readBalance(v: unknown) {
  const s = String(v ?? "").trim();
  const n = readMoney(s.replace(/^-/, ""), "The opening balance");
  return s.startsWith("-") ? round2(-n) : n;
}

export async function saveAccount(id: string | null, body: Record<string, unknown>, by: string): Promise<BankAccount> {
  const before = id ? await findAccount(id) : null;
  const pick = (key: "name" | "number" | "bank" | "ifsc" | "holder", max: number) => words(key in body ? body[key] : before?.[key], max);
  const type = String(body.type ?? before?.type ?? "") as BankType;
  if (!(type in BANK_TYPES)) throw new Problem("Choose the kind of account.");
  const name = pick("name", 80);
  if (!name) throw new Problem("Give the account a name, such as HDFC current.");
  const ifsc = pick("ifsc", 15).toUpperCase();
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Problem("That IFSC isn't right. It has 11 letters and numbers, such as HDFC0001234.");
  const openingBalance = "openingBalance" in body ? readBalance(body.openingBalance) : (before?.openingBalance ?? 0);
  const openingOn = body.openingOn ? isoDate(body.openingOn) : before?.openingOn;
  if (!openingOn) throw new Problem("Choose the day the opening balance is for.");
  if (openingOn > todayInIndia()) throw new Problem("The opening day can't be in the future.");
  const active = typeof body.active === "boolean" ? body.active : (before?.active ?? true);
  const key = id ?? "bank-" + crypto.randomBytes(5).toString("hex");
  const number = pick("number", 40);
  await changeMoney(async (client) => {
    const same = await client.query("SELECT 1 FROM exhibitor_bank_accounts WHERE lower(name) = lower($1) AND id <> $2", [name, key]);
    if (same.rowCount) throw new Problem("There's already an account with this name.", 409);
    if (before && openingOn > before.openingOn) {
      // Typed entries before the new opening day would silently stop counting.
      const { rows } = await client.query<{ date: string | null }>(
        `SELECT MIN(date)::text AS date FROM (
           SELECT date FROM exhibitor_bank_entries WHERE (account_id = $1 OR to_account_id = $1) AND cancelled_at IS NULL
           UNION ALL SELECT date FROM exhibitor_distributor_payments WHERE account_id = $1 AND cancelled_at IS NULL) x WHERE date < $2`,
        [key, openingOn]
      );
      if (rows[0].date) throw new Problem(`Money is already recorded on ${rows[0].date}, so the opening day can't be later than that.`, 409);
    }
    const values = [key, name, type, number, pick("bank", 80), ifsc, pick("holder", 120), openingBalance, openingOn, active];
    await client.query(
      id
        ? `UPDATE exhibitor_bank_accounts SET name=$2, type=$3, number=$4, bank=$5, ifsc=$6, holder=$7, opening_balance=$8, opening_on=$9, active=$10 WHERE id=$1`
        : `INSERT INTO exhibitor_bank_accounts (id, name, type, number, bank, ifsc, holder, opening_balance, opening_on, active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      values
    );
    const start = `${openingBalance.toFixed(2)} at the start of ${openingOn}`;
    if (!before) await logBank(client, key, `Added with ${start}`, by);
    else if (before.openingBalance !== openingBalance || before.openingOn !== openingOn) {
      await logBank(client, key, `Opening balance changed to ${start}. Was ${before.openingBalance.toFixed(2)} at the start of ${before.openingOn}`, by);
    }
    if (before && before.active !== active) await logBank(client, key, active ? "Switched on" : "Switched off", by);
  });
  return findAccount(key);
}

/** One with money recorded on it stays, so its balances do too. It can be switched off instead. */
export async function deleteAccount(id: string) {
  await changeMoney(async (client) => {
    const used = await client.query(
      `SELECT 1 FROM exhibitor_bank_entries WHERE account_id = $1 OR to_account_id = $1
       UNION ALL SELECT 1 FROM exhibitor_distributor_payments WHERE account_id = $1
       UNION ALL SELECT 1 FROM exhibitor_theatre_accounts WHERE account_id = $1 LIMIT 1`,
      [id]
    );
    if (used.rowCount) throw new Problem("This account has been used, so it can't be deleted. Switch it off instead.", 409);
    await client.query("DELETE FROM exhibitor_bank_accounts WHERE id = $1", [id]);
  });
}

/** Money in, money out, or a transfer to another account. */
export async function addEntry(accountId: string, body: Record<string, unknown>, by: string) {
  const direction = String(body.direction ?? "");
  if (!["in", "out", "transfer"].includes(direction)) throw new Problem("Choose money in, money out or a transfer.");
  const date = isoDate(body.date);
  if (date > todayInIndia()) throw new Problem("The date can't be in the future.");
  const amount = readMoney(body.amount, "The amount");
  if (!amount) throw new Problem("Enter the amount.");
  const category = direction === "transfer" ? "" : String(body.category ?? "");
  if (direction !== "transfer" && !(direction === "in" ? MONEY_IN : MONEY_OUT).includes(category)) throw new Problem("Choose what it was for.");
  const toId = direction === "transfer" ? String(body.toAccountId ?? "") : null;
  if (toId === accountId) throw new Problem("Choose a different account to transfer to.");
  await changeMoney(async (client) => {
    await checkAccount(client, accountId, date);
    if (toId !== null) await checkAccount(client, toId, date);
    await client.query(
      `INSERT INTO exhibitor_bank_entries (id, account_id, to_account_id, direction, date, amount, category, details, reference, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      ["move-" + crypto.randomBytes(6).toString("hex"), accountId, toId, direction, date, amount, category, words(body.details, 300), words(body.reference, 80), by]
    );
  });
}

/** A wrong entry is cancelled with a reason. A transfer is cancelled on both accounts. */
export async function cancelEntry(accountId: string, body: Record<string, unknown>, by: string) {
  const reason = words(body.reason, 200);
  if (!reason) throw new Problem("Say why this is being cancelled.");
  await changeMoney(async (client) => {
    const done = await client.query(
      `UPDATE exhibitor_bank_entries SET cancelled_at = now(), cancelled_by = $3, cancel_reason = $4
        WHERE id = $1 AND (account_id = $2 OR to_account_id = $2) AND cancelled_at IS NULL RETURNING id`,
      [String(body.entryId ?? ""), accountId, by, reason]
    );
    if (!done.rowCount) throw new Problem("That entry doesn't exist, or is already cancelled.", 404);
  });
}

/** Chooses the theatres whose show money goes into this account from a day on. Earlier days stay as they were. */
export async function setTheatres(accountId: string, body: Record<string, unknown>, by: string) {
  const from = isoDate(body.from);
  if (from > todayInIndia()) throw new Problem("The first day can't be in the future.");
  const chosen = new Set(Array.isArray(body.theatreIds) ? body.theatreIds.map(String) : []);
  await findAccount(accountId);
  const now = await theatreAccounts();
  const changes = now.filter((t) => chosen.has(t.id) !== (t.accountId === accountId));
  if (!changes.length) return;
  await changeMoney(async (client) => {
    const adding = changes.some((t) => chosen.has(t.id));
    if (adding) await checkAccount(client, accountId, from);
    for (const t of changes) {
      const into = chosen.has(t.id) ? accountId : null;
      await client.query("DELETE FROM exhibitor_theatre_accounts WHERE theatre_id = $1 AND from_on >= $2", [t.id, from]);
      await client.query("INSERT INTO exhibitor_theatre_accounts (theatre_id, from_on, account_id) VALUES ($1,$2,$3)", [t.id, from, into]);
      await logBank(client, accountId, `${t.name}'s collections ${into ? "come here" : "stop coming here"} from ${from}`, by);
      if (into && t.accountId) await logBank(client, t.accountId, `${t.name}'s collections go to another account from ${from}`, by);
    }
  });
}
