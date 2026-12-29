import type { OfficeShow } from "@/backend/shows/office";
import { clock } from "@/frontend/common/format";
import { INDIAN_COUNT, INDIAN_MONEY } from "@/shared/indian-numbers";
import { lineAmount, ticketsSold } from "@/shared/lines";
import { sum } from "./status";

/** The shows on the page as an Excel file, with a second sheet for their tickets by seat class. */
export async function downloadExcel(rows: OfficeShow[], name: string) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  /** money and counts are the columns, counted from 0, that get Indian commas. */
  const add = (title: string, head: string[], body: (string | number)[][], money: number[], counts: number[]) => {
    const sheet = XLSX.utils.aoa_to_sheet([head, ...body]);
    body.forEach((_, i) => {
      for (const [columns, format] of [[money, INDIAN_MONEY], [counts, INDIAN_COUNT]] as const) {
        for (const c of columns) {
          const cell = sheet[XLSX.utils.encode_cell({ r: i + 1, c })];
          if (cell && typeof cell.v === "number") cell.z = format;
        }
      }
    });
    // Wide enough for the longest entry, and for an amount with its commas and paise.
    sheet["!cols"] = head.map((h, c) => ({
      wch: Math.min(40, Math.max(h.length, money.includes(c) ? 14 : 8, ...body.map((r) => String(r[c] ?? "").length + (money.includes(c) ? 5 : 1)))),
    }));
    XLSX.utils.book_append_sheet(book, sheet, title);
  };
  const show = (s: OfficeShow) => [s.date, s.label, clock(s.time), s.theatreName, s.screenName, s.movieName];
  const showHead = ["Date", "Show", "Time", "Theatre", "Screen", "Movie"];
  const status = { SUBMITTED: "Waiting", DID_NOT_RUN: "Waiting", APPROVED: "Approved", SENT_BACK: "Sent back" };

  add("Shows", [...showHead, "Tickets sold", "Seats", "Tickets", "GST in tickets", "Canteen", "Parking", "Other", "Collected", "Paid online", "Status", "Didn't run because", "Entered by"], [
    ...rows.map((s) => [
      ...show(s), ticketsSold(s.tickets), s.seats || "", s.ticketTotal, s.ticketGst, s.canteenTotal, s.parkingTotal, s.otherTotal, s.income, s.online, status[s.status], s.reason ?? "", s.enteredBy ?? "",
    ]),
    ["Total", "", "", "", "", "", sum(rows, (s) => ticketsSold(s.tickets)), "", sum(rows, (s) => s.ticketTotal), sum(rows, (s) => s.ticketGst), sum(rows, (s) => s.canteenTotal), sum(rows, (s) => s.parkingTotal), sum(rows, (s) => s.otherTotal), sum(rows, (s) => s.income), sum(rows, (s) => s.online), "", "", ""],
  ], [8, 9, 10, 11, 12, 13, 14], [6, 7]);
  add("Tickets by class", [...showHead, "Seat class", "Price", "Sold", "Amount"],
    rows.flatMap((s) => s.tickets.filter((l) => l.qty).map((l) => [...show(s), l.item, l.price ?? "", l.qty ?? 0, lineAmount(l.price, l.qty)])), [7, 9], [8]);
  XLSX.writeFile(book, name);
}
