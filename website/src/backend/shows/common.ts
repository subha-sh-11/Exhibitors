import { onlineByOf, type ShowSales, type ShowTotals, type TicketLine, type VehicleLine } from "@/shared/lines";
import { round2 } from "@/shared/money";

// What both sides of a show use: how it is read from the database and added up.

/** OPEN: to enter. SUBMITTED: waiting for the admin. SENT_BACK: the admin wants a fix. */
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
  tickets: TicketLine[];
  canteen_total: string;
  parking_total: string;
  vehicles: VehicleLine[];
  other_total: string;
  online_total: string;
  edc_total: string;
  viben_total: string;
  zomato_total: string;
  is_3d: boolean;
  mc: string;
  seats: number;
  reason: string | null;
  note: string | null;
  entered_by: string | null;
  decided_by: string | null;
  decider: string | null;
  manager_phone: string | null;
};
export const SHOW = `s.id, s.theatre_id, s.screen_id, s.screen_name, s.date::text AS day, s.slot_key, s.movie_id, m.name AS movie_name,
  s.label, s.time, s.time_reason, s.is_extra, s.status, s.tickets, s.canteen_total, s.parking_total, s.vehicles, s.other_total, s.online_total, s.edc_total, s.viben_total, s.zomato_total, s.is_3d, s.mc, s.seats, s.reason, s.note,
  s.entered_by, s.decided_by, u.name AS decider, r.phone AS manager_phone`;
// The movie, the admin who decided, and the manager who entered it.
export const SHOW_FROM = `exhibitor_shows s LEFT JOIN movies m ON m.id = s.movie_id
  LEFT JOIN app_users u ON lower(u.email) = lower(s.decided_by) LEFT JOIN managers r ON r.id = s.manager_id`;
export const ONE_SHOW = "s.theatre_id = $1 AND s.screen_id = $2 AND s.date = $3 AND s.slot_key = $4";

export const salesOf = (r: ShowRow): ShowSales => ({
  tickets: r.tickets,
  canteen: Number(r.canteen_total),
  parking: Number(r.parking_total),
  vehicles: r.vehicles,
  other: Number(r.other_total),
  online: Number(r.online_total),
  onlineBy: onlineByOf(Number(r.online_total), Number(r.edc_total), Number(r.viben_total), Number(r.zomato_total)),
  is3d: r.is_3d,
  mc: Number(r.mc),
});
export const slotId = (screenId: string, slotKey: string) => `${screenId}|${slotKey}`;

export const totalsOf = (list: ShowTotals[]): ShowTotals => ({
  ticketTotal: round2(list.reduce((n, s) => n + s.ticketTotal, 0)),
  ticketGst: round2(list.reduce((n, s) => n + s.ticketGst, 0)),
  ticketNett: round2(list.reduce((n, s) => n + s.ticketNett, 0)),
  canteenTotal: round2(list.reduce((n, s) => n + s.canteenTotal, 0)),
  parkingTotal: round2(list.reduce((n, s) => n + s.parkingTotal, 0)),
  otherTotal: round2(list.reduce((n, s) => n + s.otherTotal, 0)),
  income: round2(list.reduce((n, s) => n + s.income, 0)),
});

/** What shows were paid online, added up by the database. */
export type OnlineSums = { online: string; edc: string; viben: string; zomato: string };
export const ONLINE_SUMS = "SUM(s.online_total) AS online, SUM(s.edc_total) AS edc, SUM(s.viben_total) AS viben, SUM(s.zomato_total) AS zomato";
export const onlineFrom = (r: OnlineSums | undefined) => onlineByOf(Number(r?.online ?? 0), Number(r?.edc ?? 0), Number(r?.viben ?? 0), Number(r?.zomato ?? 0));

/** Shows added up by the database, which sends each sum as text. */
export type Sums = { tickets: string; ticket_gst: string; ticket_nett: string; canteen: string; parking: string; other: string };
export const SUMS = `SUM(s.ticket_total) AS tickets, SUM(s.ticket_gst) AS ticket_gst, SUM(s.ticket_nett) AS ticket_nett,
  SUM(s.canteen_total) AS canteen, SUM(s.parking_total) AS parking, SUM(s.other_total) AS other`;
export function totalsFrom(r: Sums): ShowTotals {
  const [ticketTotal, ticketGst, ticketNett, canteenTotal, parkingTotal, otherTotal] = [r.tickets, r.ticket_gst, r.ticket_nett, r.canteen, r.parking, r.other].map(Number);
  return { ticketTotal, ticketGst, ticketNett, canteenTotal, parkingTotal, otherTotal, income: round2(ticketTotal + canteenTotal + parkingTotal + otherTotal) };
}
