import { addDays, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { ONLINE_SUMS, onlineFrom, SUMS, totalsFrom, type OnlineSums, type Sums } from "@/backend/shows/common";
import { getTheatre, listTheatres } from "@/backend/theatres";
import { cashOf, kindTitle, type Cash } from "@/shared/cash";
import { ONLINE, type OnlineBy } from "@/shared/lines";
import { round2 } from "@/shared/money";

// Each theatre's cash book. It begins with the cash an admin says was already there. A day opens with the cash the day before closed at. What its shows took in
// cash is added, money out is taken away, and the closing is what should be left at the theatre.
//
// No balance is stored: it's all added up from that starting cash, the shows and the money out. So correcting
// any of them puts every later day right by itself.

const COLLECTED = "s.ticket_total + s.canteen_total + s.parking_total + s.other_total";

/** These theatres' cash on one day, by theatre id. */
export async function cashOn(theatreIds: string[], date: string): Promise<Map<string, Cash>> {
  const [starts, shows, outs] = await Promise.all([
    query<{ id: string; start: string }>("SELECT id::text AS id, cash_start AS start FROM theatres WHERE id::text = ANY($1)", [theatreIds]),
    query<{ id: string; before: string; collected: string; online: string }>(
      `SELECT s.theatre_id AS id, COALESCE(SUM(${COLLECTED} - s.online_total) FILTER (WHERE s.date < $2), 0) AS before,
              COALESCE(SUM(${COLLECTED}) FILTER (WHERE s.date = $2), 0) AS collected,
              COALESCE(SUM(s.online_total) FILTER (WHERE s.date = $2), 0) AS online
         FROM exhibitor_shows s WHERE s.theatre_id = ANY($1) AND s.date <= $2 GROUP BY 1`,
      [theatreIds, date]
    ),
    query<{ id: string; before: string; today: string }>(
      `SELECT theatre_id AS id, COALESCE(SUM(amount) FILTER (WHERE date < $2), 0) AS before, COALESCE(SUM(amount) FILTER (WHERE date = $2), 0) AS today
         FROM exhibitor_money_out WHERE theatre_id = ANY($1) AND date <= $2 AND removed_at IS NULL GROUP BY 1`,
      [theatreIds, date]
    ),
  ]);
  const startAt = new Map(starts.map((r) => [r.id, Number(r.start)]));
  const showsAt = new Map(shows.map((r) => [r.id, r]));
  const outAt = new Map(outs.map((r) => [r.id, r]));
  return new Map(
    theatreIds.map((id) => {
      const [s, o] = [showsAt.get(id), outAt.get(id)];
      const opening = round2((startAt.get(id) ?? 0) + Number(s?.before ?? 0) - Number(o?.before ?? 0));
      return [id, cashOf(opening, Number(s?.collected ?? 0), Number(s?.online ?? 0), Number(o?.today ?? 0))];
    })
  );
}

/** Every theatre's cash book today. */
export async function listCashBooks() {
  const today = todayInIndia();
  const theatres = await listTheatres();
  const [cash, closed] = await Promise.all([
    cashOn(theatres.map((t) => t.id), today),
    query<{ id: string }>("SELECT theatre_id AS id FROM exhibitor_days WHERE date = $1", [today]),
  ]);
  const closedToday = new Set(closed.map((c) => c.id));
  return theatres
    .map((t) => ({ id: t.id, name: t.name, place: t.centre, region: t.region, closedToday: closedToday.has(t.id), ...cash.get(t.id)! }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export type CashBookRow = Awaited<ReturnType<typeof listCashBooks>>[number];

export type MoneyOutRow = {
  id: string;
  day: string;
  amount: string;
  kind: string;
  note: string;
  manager_id: string | null;
  entered_by: string;
  removed_by: string | null;
  replaced_by: string | null;
};
const entryOf = (r: MoneyOutRow) => ({
  id: r.id,
  date: r.day,
  amount: Number(r.amount),
  kind: r.kind,
  title: kindTitle(r.kind),
  note: r.note,
  enteredBy: r.entered_by,
  /** Null when an admin entered it, or corrected it last. */
  managerId: r.manager_id,
});
export type MoneyOut = ReturnType<typeof entryOf>;

/** One theatre's cash book between two days, newest first. It's this month unless days are chosen. */
export async function getCashBook(id: string, asked: { from?: string; to?: string }) {
  const theatre = await getTheatre(id);
  const today = todayInIndia();
  const to = asked.to && isoDate(asked.to) < today ? asked.to : today;
  const from = asked.from ? isoDate(asked.from) : `${to.slice(0, 8)}01`;
  if (from > to) throw new Problem("The first day can't be after the last day.");
  const [start, [began], shows, outs, closed] = await Promise.all([
    cashOn([id], from),
    query<{ amount: string; by: string }>("SELECT cash_start AS amount, cash_start_by AS by FROM theatres WHERE id::text = $1", [id]),
    query<Sums & OnlineSums & { day: string; shows: string }>(
      `SELECT s.date::text AS day, COUNT(*) FILTER (WHERE s.reason IS NULL) AS shows, ${ONLINE_SUMS}, ${SUMS}
         FROM exhibitor_shows s WHERE s.theatre_id = $1 AND s.date >= $2 AND s.date <= $3 GROUP BY 1`,
      [id, from, to]
    ),
    query<MoneyOutRow>(
      `SELECT id, date::text AS day, amount, kind, note, manager_id, entered_by, removed_by, replaced_by
         FROM exhibitor_money_out WHERE theatre_id = $1 AND date >= $2 AND date <= $3 ORDER BY date, created_at, id`,
      [id, from, to]
    ),
    query<{ day: string }>("SELECT date::text AS day FROM exhibitor_days WHERE theatre_id = $1 AND date >= $2 AND date <= $3", [id, from, to]),
  ]);
  const closedOn = new Set(closed.map((c) => c.day));
  const showsOn = new Map(shows.map((r) => [r.day, r]));
  const outsOn = new Map<string, MoneyOut[]>();
  for (const r of outs) if (!r.removed_by) outsOn.set(r.day, [...(outsOn.get(r.day) ?? []), entryOf(r)]);

  const opening = start.get(id)!.opening;
  let balance = opening;
  const days = [...new Set([...showsOn.keys(), ...outsOn.keys()])].sort().map((date) => {
    const row = showsOn.get(date);
    const sums = totalsFrom(row ?? { tickets: "0", ticket_gst: "0", ticket_nett: "0", canteen: "0", parking: "0", other: "0" });
    const entries = outsOn.get(date) ?? [];
    const cash = cashOf(balance, sums.income, Number(row?.online ?? 0), entries.reduce((n, e) => n + e.amount, 0));
    balance = cash.closing;
    return { date, shows: Number(row?.shows ?? 0), closed: closedOn.has(date), ...sums, ...cash, onlineBy: onlineFrom(row), entries };
  });
  const sum = (key: "collected" | "online" | "moneyOut") => round2(days.reduce((n, d) => n + d[key], 0));
  return {
    theatre: { id, name: theatre.name, place: theatre.centre, region: theatre.region, deleted: theatre.removed },
    /** The cash that was there when the book began. by is empty until an admin sets it. */
    start: { amount: Number(began.amount), by: began.by },
    from,
    to,
    today,
    total: cashOf(opening, sum("collected"), sum("online"), sum("moneyOut")),
    /** What was paid online, by where it came in. */
    onlineBy: Object.fromEntries(ONLINE.map((o) => [o.key, round2(days.reduce((n, d) => n + d.onlineBy[o.key], 0))])) as OnlineBy,
    /** A day with no shows and no money out isn't listed: it closed where it opened. */
    days: days.reverse(),
    /** Money out that was taken off or corrected, newest first, so nothing disappears without a trace. */
    removed: outs
      .filter((r) => r.removed_by)
      .reverse()
      .map((r) => ({ ...entryOf(r), removedBy: r.removed_by!, corrected: !!r.replaced_by })),
  };
}
export type CashBook = Awaited<ReturnType<typeof getCashBook>>;
export type CashDay = CashBook["days"][number];

/** How far back a manager can add or change money out. The app goes back as many days. */
export const MANAGER_DAYS = 7;
export const managerFrom = () => addDays(todayInIndia(), -MANAGER_DAYS);
