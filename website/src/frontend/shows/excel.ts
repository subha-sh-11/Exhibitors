import type { OfficeShow } from "@/backend/shows/office";
import { clock } from "@/frontend/common/format";
import { lineAmount, ticketsSold } from "@/shared/lines";
import { sum } from "./status";

/** The shows on the page as an Excel file, with a sheet for each kind of income. */
export async function downloadExcel(rows: OfficeShow[], name: string) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const add = (title: string, head: string[], body: (string | number)[][]) =>
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([head, ...body]), title);
  const show = (s: OfficeShow) => [s.date, s.label, clock(s.time), s.theatreName, s.screenName, s.movieName];
  const showHead = ["Date", "Show", "Time", "Theatre", "Screen", "Movie"];
  const status = { SUBMITTED: "Waiting", DID_NOT_RUN: "Waiting", APPROVED: "Approved", SENT_BACK: "Sent back" };

  add("Shows", [...showHead, "Tickets sold", "Seats", "Tickets", "GST in tickets", "Canteen", "Parking", "Other", "Collected", "Status", "Didn't run because", "Entered by"], [
    ...rows.map((s) => [
      ...show(s), ticketsSold(s.tickets), s.seats || "", s.ticketTotal, s.ticketGst, s.canteenTotal, s.parkingTotal, s.otherTotal, s.income, status[s.status], s.reason ?? "", s.enteredBy ?? "",
    ]),
    ["Total", "", "", "", "", "", sum(rows, (s) => ticketsSold(s.tickets)), "", sum(rows, (s) => s.ticketTotal), sum(rows, (s) => s.ticketGst), sum(rows, (s) => s.canteenTotal), sum(rows, (s) => s.parkingTotal), sum(rows, (s) => s.otherTotal), sum(rows, (s) => s.income), "", "", ""],
  ]);
  for (const [title, key] of [["Tickets", "tickets"], ["Canteen", "canteen"], ["Other income", "other"]] as const) {
    add(title, [...showHead, key === "tickets" ? "Seat class" : "Item", "Price", "Sold", "Amount"],
      rows.flatMap((s) => s[key].filter((l) => l.qty).map((l) => [...show(s), l.item, l.price ?? "", l.qty ?? 0, lineAmount(l.price, l.qty)])));
  }
  add("Parking", [...showHead, "Vehicle", "Rate", "Vehicles", "Spaces", "Amount"],
    rows.flatMap((s) => s.parking.filter((l) => l.vehicles).map((l) => [...show(s), l.type, l.rate ?? "", l.vehicles ?? 0, l.slots ?? "", lineAmount(l.rate, l.vehicles)])));
  XLSX.writeFile(book, name);
}
