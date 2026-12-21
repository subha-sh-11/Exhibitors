import { listBookings, type Booking } from "@/backend/bookings";
import { addDays, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { salesOf, SHOW, SHOW_FROM, slotId, type ShowRow } from "@/backend/shows/common";
import { getSetups, listTheatres } from "@/backend/theatres";
import { shareOf, weekOf } from "@/shared/deals";
import { CANTEEN_GST, gstIn, PARKING_GST, ticketTax } from "@/shared/gst";
import { NOTHING_SOLD, type ShowSales } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { isRegion, REGIONS, type Region } from "@/shared/regions";

// The daily report: every theatre's shows on one day, one row each, for the office's Excel sheet.

/** How a show's nett is shared. Null when there's no booking to say. */
export type Share =
  | { kind: "share"; distributorPct: number }
  /** The theatre keeps its rent, and the distributor gets the rest. */
  | { kind: "rent" }
  /** One amount for the whole run, so a day's nett stays with the theatre. */
  | { kind: "fixed" }
  | null;

export type ReportShow = {
  region: Region;
  date: string;
  area: string;
  theatre: string;
  show: string;
  time: string | null;
  distributor: string;
  movie: string;
  sales: ShowSales;
  share: Share;
  deal: string;
  /** Rent for a week, and this show's part of the day's. 0 when there's none. */
  rentWeek: number;
  rentShow: number;
  status: string;
};

const STATUS = { SUBMITTED: "Waiting for approval", APPROVED: "Approved", SENT_BACK: "Sent back", DID_NOT_RUN: "Didn't run" };

/** One show's part of an amount spread over n of them, to the paisa. The last takes what rounding leaves. */
const partOf = (whole: number, i: number, n: number) => (i < n - 1 ? round2(whole / n) : round2(whole - round2(whole / n) * (n - 1)));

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
  const [everywhere, bookings, entered, closed] = await Promise.all([
    listTheatres({ withDeleted: true }),
    listBookings(),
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
  const bookingFor = (r: ShowRow) =>
    bookings.find((b) => b.theatreId === r.theatre_id && b.movieId === r.movie_id && b.startsOn <= date && (!b.endsOn || b.endsOn >= date));

  return theatres.flatMap((t) => {
    const shows = entered.filter((r) => r.theatre_id === t.id);
    const nameOf = (screen: string) => (t.screens.length > 1 && screen ? `${t.name}, ${screen}` : t.name);
    const taken = new Set(shows.map((r) => slotId(r.screen_id, r.slot_key)));
    const place = { region: t.region, date, area: [...new Set([t.centre, t.district].filter(Boolean))].join(", "), rentWeek: t.rentWeek };

    const sent = shows.map((r) => {
      const b = bookingFor(r);
      return {
        ...place,
        screenId: r.screen_id,
        theatre: nameOf(r.screen_name),
        show: r.label,
        time: r.time,
        distributor: b?.distributorName ?? "",
        movie: r.movie_name ?? "",
        sales: salesOf(r),
        share: shareFor(b, date),
        deal: b?.termsText ?? "No booking",
        status: r.reason ? `Didn't run: ${r.reason}` : STATUS[r.status],
        ...rentDeal(b, r, shows),
      };
    });
    const empty: typeof sent = (t.removed ? [] : t.screens).flatMap((s) =>
      (setups.get(t.id)?.timings ?? [])
        .filter((x) => !taken.has(slotId(s.id, x.key)))
        .map((x) => ({
          ...place,
          screenId: s.id,
          theatre: nameOf(s.name),
          show: x.label,
          time: x.time,
          distributor: "",
          movie: "",
          sales: { ...NOTHING_SOLD, mc: t.mc },
          share: null,
          deal: "",
          status: closedAt.has(t.id) ? "No show" : "Not entered",
          rentShow: null,
        }))
    );
    const order = new Map(t.screens.map((s, i) => [s.id, i]));
    const rows = [...sent, ...empty].sort(
      (a, b) => (order.get(a.screenId) ?? 99) - (order.get(b.screenId) ?? 99) || (a.time ?? "99").localeCompare(b.time ?? "99")
    );
    // The theatre's own rent for the day is spread over its shows, except those on a rent deal.
    const spread = rows.filter((r) => r.rentShow === null);
    return rows.map((r) => ({ ...r, rentShow: r.rentShow ?? partOf(round2(t.rentWeek / 7), spread.indexOf(r), spread.length) }));
  });
}

const shareFor = (b: Booking | undefined, date: string): Share =>
  !b ? null : b.terms.kind === "share" ? { kind: "share", distributorPct: shareOf(b.terms, weekOf(b.startsOn, date)) } : { kind: b.terms.kind };

/** On a rent deal, the day's rent is spread over the movie's shows that sold tickets, the days Bookings counts. */
function rentDeal(b: Booking | undefined, r: ShowRow, shows: ShowRow[]): { rentWeek?: number; rentShow: number | null } {
  if (b?.terms.kind !== "rent") return { rentShow: null };
  const rentWeek = b.terms.rentPer === "day" ? b.terms.rent * 7 : b.terms.rent;
  const sold = shows.filter((x) => x.movie_id === r.movie_id && ticketTax(x.tickets, x.is_3d, 0).gross > 0);
  const at = sold.indexOf(r);
  return { rentWeek, rentShow: at < 0 ? 0 : partOf(round2(rentWeek / 7), at, sold.length) };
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
    const day = { date, theatres: new Set(list.map((r) => r.theatre_id)).size, shows: 0, waiting: 0, sentBack: 0, sold: 0, gross: 0, gst: 0, collected: 0 };
    for (const r of list) {
      const sales = salesOf(r);
      const tax = ticketTax(sales.tickets, sales.is3d, sales.mc);
      if (!r.reason) day.shows++;
      if (r.status === "SUBMITTED" || r.status === "DID_NOT_RUN") day.waiting++;
      if (r.status === "SENT_BACK") day.sentBack++;
      day.sold += tax.five.sold + tax.eighteen.sold;
      day.gross += tax.gross;
      day.gst += tax.gst + gstIn(sales.canteen, CANTEEN_GST) + gstIn(sales.parking, PARKING_GST);
      day.collected += tax.gross + sales.canteen + sales.parking + sales.other;
    }
    days.push({ ...day, gross: round2(day.gross), gst: round2(day.gst), collected: round2(day.collected) });
  }
  return { today, theatres: theatres.filter((t) => !t.removed).length, days };
}
export type DailyList = Awaited<ReturnType<typeof dailyList>>;
