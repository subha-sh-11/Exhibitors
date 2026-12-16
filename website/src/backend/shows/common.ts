import type { ItemLine, ParkingLine, ShowLines, ShowTotals } from "@/shared/lines";
import { round2 } from "@/shared/money";

// What both sides of a show use: how it is read from the database and added up.

/** OPEN: to enter. SUBMITTED: waiting for the office. SENT_BACK: the office wants a fix. */
export type ShowStatus = "OPEN" | "SUBMITTED" | "APPROVED" | "SENT_BACK" | "DID_NOT_RUN";

export type ShowRow = {
  id: string;
  theatre_id: string;
  screen_id: string;
  screen_name: string;
  day: string;
  slot_key: string;
  movie_id: string;
  movie_name: string | null;
  label: string;
  time: string | null;
  time_reason: string | null;
  is_extra: boolean;
  status: Exclude<ShowStatus, "OPEN">;
  tickets: ItemLine[];
  canteen: ItemLine[];
  parking: ParkingLine[];
  other: ItemLine[];
  seats: number;
  reason: string | null;
  note: string | null;
  entered_by: string | null;
  decided_by: string | null;
  decider: string | null;
  rep_phone: string | null;
};
export const SHOW = `s.id, s.theatre_id, s.screen_id, s.screen_name, s.date::text AS day, s.slot_key, s.movie_id, m.name AS movie_name,
  s.label, s.time, s.time_reason, s.is_extra, s.status, s.tickets, s.canteen, s.parking, s.other, s.seats, s.reason, s.note,
  s.entered_by, s.decided_by, u.name AS decider, r.phone AS rep_phone`;
// The movie, who at the office decided, and the representative who entered it.
export const SHOW_FROM = `exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id
  LEFT JOIN app_users u ON lower(u.email) = lower(s.decided_by) LEFT JOIN reps r ON r.id = s.rep_id`;
export const ONE_SHOW = "s.theatre_id = $1 AND s.screen_id = $2 AND s.date = $3 AND s.slot_key = $4";

export const linesOf = (r: ShowRow): ShowLines => ({ tickets: r.tickets, canteen: r.canteen, parking: r.parking, other: r.other });
export const slotId = (screenId: string, slotKey: string) => `${screenId}|${slotKey}`;

export const totalsOf = (list: ShowTotals[]): ShowTotals => ({
  ticketTotal: round2(list.reduce((n, s) => n + s.ticketTotal, 0)),
  ticketGst: round2(list.reduce((n, s) => n + s.ticketGst, 0)),
  canteenTotal: round2(list.reduce((n, s) => n + s.canteenTotal, 0)),
  parkingTotal: round2(list.reduce((n, s) => n + s.parkingTotal, 0)),
  otherTotal: round2(list.reduce((n, s) => n + s.otherTotal, 0)),
  income: round2(list.reduce((n, s) => n + s.income, 0)),
});

/** Shows added up by the database, which sends each sum as text. */
export type Sums = { tickets: string; ticket_gst: string; canteen: string; parking: string; other: string };
export const SUMS = `SUM(s.ticket_total) AS tickets, SUM(s.ticket_gst) AS ticket_gst, SUM(s.canteen_total) AS canteen,
  SUM(s.parking_total) AS parking, SUM(s.other_total) AS other`;
export function totalsFrom(r: Sums): ShowTotals {
  const [ticketTotal, ticketGst, canteenTotal, parkingTotal, otherTotal] = [r.tickets, r.ticket_gst, r.canteen, r.parking, r.other].map(Number);
  return { ticketTotal, ticketGst, canteenTotal, parkingTotal, otherTotal, income: round2(ticketTotal + canteenTotal + parkingTotal + otherTotal) };
}
