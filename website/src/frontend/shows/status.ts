import type { OfficeShow } from "@/backend/shows/office";
import { ticketsSold } from "@/shared/lines";

export type StatusTab = "all" | "waiting" | "sent_back" | "approved";
export const isWaiting = (s: OfficeShow) => s.status === "SUBMITTED" || s.status === "DID_NOT_RUN";
export const inTab = (s: OfficeShow, tab: StatusTab) =>
  tab === "all" || (tab === "waiting" ? isWaiting(s) : s.status === (tab === "approved" ? "APPROVED" : "SENT_BACK"));

/** More tickets than the screen has seats. A screen with no seats set is never over. */
export const overSeats = (s: OfficeShow) => s.seats > 0 && ticketsSold(s.tickets) > s.seats;
export const sum = (shows: OfficeShow[], pick: (s: OfficeShow) => number) => Math.round(shows.reduce((n, s) => n + pick(s), 0) * 100) / 100;
