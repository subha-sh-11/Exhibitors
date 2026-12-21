import { listBookings, type Booking } from "@/backend/bookings";
import { addDays, todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { isoDate } from "@/backend/core/input";
import { dayName, getMovie } from "@/backend/movies";
import { listTheatres } from "@/backend/theatres";
import { round2 } from "@/shared/money";

// A movie's daily report: each theatre it plays at, what each collected on one day, and its run so far.

/** The day picker goes back at most this far. */
const MOST_DAYS = 400;

type SumRow = {
  id: string;
  shows: string;
  waiting: string;
  gross: string;
  gst: string;
  nett: string;
  audience: string;
  canteen: string;
  parking: string;
  other: string;
  run_shows: string;
  run_gross: string;
  run_audience: string;
  run_collected: string;
};

/** The booking that covers the day, else the one nearest to it. */
function bookingOn(list: Booking[], date: string): Booking | undefined {
  return (
    list.find((b) => b.startsOn <= date && (!b.endsOn || b.endsOn >= date)) ??
    [...list].filter((b) => b.startsOn <= date).sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0] ??
    [...list].sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0]
  );
}

/**
 * Every theatre the movie plays at: its booked theatres and any with shows, or every theatre while it
 * has no booking. A deleted theatre is there only for the shows it had. Gross is what the tickets sold for, GST included; nett is that less the GST and
 * the maintenance charge. The run adds up every day up to and including this one.
 */
export async function movieReport(movieId: string, day: string | null) {
  const movie = await getMovie(movieId);
  const today = todayInIndia();
  const [theatres, numbers, bookings, [span]] = await Promise.all([
    listTheatres({ withDeleted: true }),
    query<{ id: string; sno: number | null }>("SELECT id::text AS id, sno FROM theatres"),
    listBookings({ movieId }),
    query<{ first: string | null; last: string | null }>(
      "SELECT MIN(date)::text AS first, MAX(date)::text AS last FROM exhibitor_shows WHERE movie_id = $1",
      [movieId]
    ),
  ]);
  const date = day ? isoDate(day) : movie.status === "finished" && span.last ? span.last : today;

  // From the earliest of its release, first show and first booked day, to today.
  const starts = [movie.releaseOn, span.first, ...bookings.map((b) => b.startsOn)].filter((d): d is string => !!d && d <= today);
  const first = [...starts].sort()[0] ?? today;
  const days: { date: string; name: string | null }[] = [];
  for (let d = today; d >= first && days.length < MOST_DAYS; d = addDays(d, -1)) days.push({ date: d, name: dayName(d, movie.releaseOn) });

  const sums = await query<SumRow>(
    `SELECT s.theatre_id AS id,
            COUNT(*) FILTER (WHERE s.date = $2 AND s.reason IS NULL) AS shows,
            COUNT(*) FILTER (WHERE s.date = $2 AND s.status IN ('SUBMITTED', 'DID_NOT_RUN')) AS waiting,
            COALESCE(SUM(s.ticket_total) FILTER (WHERE s.date = $2), 0) AS gross,
            COALESCE(SUM(s.ticket_gst) FILTER (WHERE s.date = $2), 0) AS gst,
            COALESCE(SUM(s.ticket_nett) FILTER (WHERE s.date = $2), 0) AS nett,
            COALESCE(SUM(a.n) FILTER (WHERE s.date = $2), 0) AS audience,
            COALESCE(SUM(s.canteen_total) FILTER (WHERE s.date = $2), 0) AS canteen,
            COALESCE(SUM(s.parking_total) FILTER (WHERE s.date = $2), 0) AS parking,
            COALESCE(SUM(s.other_total) FILTER (WHERE s.date = $2), 0) AS other,
            COUNT(*) FILTER (WHERE s.reason IS NULL) AS run_shows,
            COALESCE(SUM(s.ticket_total), 0) AS run_gross,
            COALESCE(SUM(a.n), 0) AS run_audience,
            COALESCE(SUM(s.ticket_total + s.canteen_total + s.parking_total + s.other_total), 0) AS run_collected
       FROM exhibitor_shows s
       -- Tickets sold on the show: the audience.
       CROSS JOIN LATERAL (SELECT COALESCE(SUM(NULLIF(l ->> 'qty', '')::numeric), 0) AS n FROM jsonb_array_elements(s.tickets) l) a
      WHERE s.movie_id = $1 AND s.date <= $2::date
      GROUP BY s.theatre_id`,
    [movieId, date]
  );
  const byTheatre = new Map(sums.map((r) => [r.id, r]));
  const sno = new Map(numbers.map((r) => [r.id, r.sno == null ? null : Number(r.sno)]));
  const booked = new Map<string, Booking[]>();
  for (const b of bookings) booked.set(b.theatreId, [...(booked.get(b.theatreId) ?? []), b]);

  const rows = theatres
    .filter((t) => byTheatre.has(t.id) || (!t.removed && (!bookings.length || booked.has(t.id))))
    .map((t) => {
      const s = byTheatre.get(t.id);
      const n = (v: string | undefined) => round2(Number(v ?? 0));
      const [gross, gst, nett, canteen, parking, other] = [s?.gross, s?.gst, s?.nett, s?.canteen, s?.parking, s?.other].map(n);
      return {
        id: t.id,
        /** Its number in the centres list it was imported from. */
        no: sno.get(t.id) ?? null,
        name: t.name,
        place: t.centre,
        region: t.region,
        district: t.district,
        type: t.type,
        screens: t.screens.length,
        deal: bookingOn(booked.get(t.id) ?? [], date)?.termsText ?? null,
        shows: Number(s?.shows ?? 0),
        waiting: Number(s?.waiting ?? 0),
        gross,
        gst,
        nett,
        audience: Number(s?.audience ?? 0),
        canteen,
        parking,
        other,
        collected: round2(gross + canteen + parking + other),
        runShows: Number(s?.run_shows ?? 0),
        runGross: n(s?.run_gross),
        runAudience: Number(s?.run_audience ?? 0),
        runCollected: n(s?.run_collected),
      };
    })
    .sort(
      (a, b) =>
        (a.type === b.type ? 0 : a.type === "multiplex" ? -1 : 1) ||
        (a.no ?? Infinity) - (b.no ?? Infinity) ||
        a.name.localeCompare(b.name)
    );

  return { movie, today, date, days, booked: bookings.length > 0, theatres: rows };
}
export type MovieReport = Awaited<ReturnType<typeof movieReport>>;
export type ReportRow = MovieReport["theatres"][number];
