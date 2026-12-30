import { addDays, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { sharesOfMovies } from "@/backend/sharing/store";
import { salesOf, SHOW, SHOW_FROM, slotId, type ShowRow } from "@/backend/shows/common";
import { getSetups, listTheatres } from "@/backend/theatres";
import { CANTEEN_GST, gstIn, PARKING_GST, ticketTax } from "@/shared/gst";
import { NOTHING_SOLD, type ShowSales } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { isRegion, REGIONS, type Region } from "@/shared/regions";
import type { Share } from "@/shared/sharing";

// The daily report: every theatre's shows on one day, one row each, for the office's Excel sheet.

export type ReportShow = {
  region: Region;
  date: string;
  area: string;
  theatre: string;
  show: string;
  time: string | null;
  movie: string;
  /** Seats in the screen, or 0 when they aren't set. */
  seats: number;
  /** It ran and its figures are in, so how full it was can be worked out. */
  ran: boolean;
  sales: ShowSales;
  /** What the distributor and the theatre each get, by the rules on the Terms page. Null for a show that didn't run. */
  share: Share | null;
  status: string;
};

const STATUS = { SUBMITTED: "Waiting for approval", APPROVED: "Approved", SENT_BACK: "Sent back", DID_NOT_RUN: "Didn't run" };

/** The region asked for, or null for all of them. */
function readRegion(v: string | null): Region | null {
  if (!v) return null;
  if (!isRegion(v)) throw new Problem("Choose one of the regions.");
  return v;
}

/** One day's rows, region by region. */
export async function dailyRows(day: string, regionAsked: string | null): Promise<ReportShow[]> {
  const region = readRegion(regionAsked);
  const date = isoDate(day);
  if (date > todayInIndia()) throw new Problem("That day hasn't come yet.");
  const [everywhere, entered, closed] = await Promise.all([
    listTheatres({ withDeleted: true }),
    query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.date = $1`, [date]),
    query<{ id: string }>("SELECT theatre_id AS id FROM exhibitor_days WHERE date = $1", [date]),
  ]);
  const theatres = everywhere
    .filter((t) => !region || t.region === region)
    // A deleted theatre is only there on the days it had shows.
    .filter((t) => !t.removed || entered.some((r) => r.theatre_id === t.id))
    .sort((a, b) => REGIONS.indexOf(a.region) - REGIONS.indexOf(b.region));
  const setups = await getSetups(theatres.map((t) => t.id));
  const closedAt = new Set(closed.map((c) => c.id));
  // A share can depend on the movie's other days, such as the rest of its block of 28 shows.
  const shared = await sharesOfMovies(entered.filter((r) => !r.reason).map((r) => r.movie_id));
  const shareOf = new Map(shared.map((s) => [s.row.id, s.share]));

  return theatres.flatMap((t) => {
    const shows = entered.filter((r) => r.theatre_id === t.id);
    const nameOf = (screen: string) => (t.screens.length > 1 && screen ? `${t.name}, ${screen}` : t.name);
    const seatsIn = new Map(t.screens.map((s) => [s.id, s.seats]));
    const taken = new Set(shows.map((r) => slotId(r.screen_id, r.slot_key)));
    const place = { region: t.region, date, area: [...new Set([t.centre, t.district].filter(Boolean))].join(", ") };

    const sent = shows.map((r) => ({
      ...place,
      screenId: r.screen_id,
      theatre: nameOf(r.screen_name),
      show: r.label,
      time: r.time,
      movie: r.movie_name ?? "",
      seats: r.seats || seatsIn.get(r.screen_id) || 0,
      ran: !r.reason,
      sales: salesOf(r),
      share: shareOf.get(r.id) ?? null,
      status: r.reason ? `Didn't run: ${r.reason}` : STATUS[r.status],
    }));
    const empty: typeof sent = (t.removed ? [] : t.screens).flatMap((s) =>
      (setups.get(t.id)?.timings ?? [])
        .filter((x) => !taken.has(slotId(s.id, x.key)))
        .map((x) => ({
          ...place,
          screenId: s.id,
          theatre: nameOf(s.name),
          show: x.label,
          time: x.time,
          movie: "",
          seats: s.seats,
          ran: false,
          sales: { ...NOTHING_SOLD, mc: t.mc },
          share: null,
          status: closedAt.has(t.id) ? "No show" : "Not entered",
        }))
    );
    const order = new Map(t.screens.map((s, i) => [s.id, i]));
    return [...sent, ...empty].sort(
      (a, b) => (order.get(a.screenId) ?? 99) - (order.get(b.screenId) ?? 99) || (a.time ?? "99").localeCompare(b.time ?? "99")
    );
  });
}

const MOST_DAYS = 92;

/** Each day between two dates, newest first: how much has come in and what it adds up to. */
export async function dailyList(from: string | null, to: string | null, regionAsked: string | null) {
  const region = readRegion(regionAsked);
  const today = todayInIndia();
  const last = to && isoDate(to) < today ? isoDate(to) : today;
  const first = from ? isoDate(from) : addDays(last, -13);
  if (first > last) throw new Problem("The first day can't be after the last.");
  if (addDays(first, MOST_DAYS - 1) < last) throw new Problem(`Choose at most ${MOST_DAYS} days.`);
  const [theatres, entered] = await Promise.all([
    query<{ id: string; removed: boolean }>("SELECT id::text AS id, removed_at IS NOT NULL AS removed FROM theatres WHERE $1::text IS NULL OR region = $1", [region]),
    query<ShowRow>(`SELECT ${SHOW} FROM ${SHOW_FROM} WHERE s.date >= $1 AND s.date <= $2`, [first, last]),
  ]);
  const here = new Set(theatres.map((t) => t.id));
  // A deleted theatre's shows still count.
  const shows = region ? entered.filter((r) => here.has(r.theatre_id)) : entered;
  const byDay = new Map<string, ShowRow[]>();
  for (const r of shows) {
    const list = byDay.get(r.day);
    if (list) list.push(r);
    else byDay.set(r.day, [r]);
  }
  const days = [];
  for (let date = last; date >= first; date = addDays(date, -1)) {
    const list = byDay.get(date) ?? [];
    const day = { date, theatres: new Set(list.map((r) => r.theatre_id)).size, shows: 0, waiting: 0, sentBack: 0, sold: 0, seats: 0, seated: 0, gross: 0, gst: 0, collected: 0 };
    for (const r of list) {
      const sales = salesOf(r);
      const tax = ticketTax(sales.tickets, sales.is3d, sales.mc);
      if (!r.reason) day.shows++;
      if (r.status === "SUBMITTED" || r.status === "DID_NOT_RUN") day.waiting++;
      if (r.status === "SENT_BACK") day.sentBack++;
      const sold = tax.five.sold + tax.eighteen.sold;
      day.sold += sold;
      if (!r.reason && r.seats) {
        day.seats += r.seats;
        day.seated += sold;
      }
      day.gross += tax.gross;
      day.gst += tax.gst + gstIn(sales.canteen, CANTEEN_GST) + gstIn(sales.parking, PARKING_GST);
      day.collected += tax.gross + sales.canteen + sales.parking + sales.other;
    }
    days.push({ ...day, gross: round2(day.gross), gst: round2(day.gst), collected: round2(day.collected) });
  }
  return { today, theatres: theatres.filter((t) => !t.removed).length, days };
}
export type DailyList = Awaited<ReturnType<typeof dailyList>>;
