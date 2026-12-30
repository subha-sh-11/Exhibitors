import ExcelJS from "exceljs";
import { INDIAN_COUNT, INDIAN_MONEY } from "@/shared/indian-numbers";
import { filledPct } from "@/shared/seats";
import { ONLINE_IN, VIEW_TITLE, type View } from "@/shared/reports";
import type { EveryView, ReportRow } from "./sums";

// The report as an Excel file: a sheet each for states, regions, theatres and movies, on the same days and filters.
// Totals are formulas, so a number corrected by hand carries through.

const MONEY = INDIAN_MONEY;
const COUNT = INDIAN_COUNT;
const FILL = { head: "FFB4C6E7", total: "FFFFF2CC" };
const EDGE = { style: "thin", color: { argb: "FFBFBFBF" } } as const;

type Value = string | number | null | { formula: string; result: number };
type Column = {
  head: string;
  width: number;
  format?: string;
  /** Added up in the total row. */
  sum?: boolean;
  value: (r: ReportRow, cell: (head: string) => string) => Value;
};

const amount = (head: string, pick: (r: ReportRow) => number, width = 15): Column => ({ head, width, format: MONEY, sum: true, value: pick });
const counted = (head: string, pick: (r: ReportRow) => number, width = 10, sum = true): Column => ({ head, width, format: COUNT, sum, value: pick });
const formula = (head: string, of: (c: (head: string) => string) => string, result: (r: ReportRow) => number, width = 16): Column => ({
  head,
  width,
  format: MONEY,
  sum: true,
  value: (r, c) => ({ formula: of(c), result: result(r) }),
});

function columnsFor(view: View): Column[] {
  return [
    { head: VIEW_TITLE[view], width: 26, value: (r) => r.name },
    { head: "Details", width: 34, value: (r) => r.detail },
    // Not added up: a theatre that played two movies would count twice.
    ...(view === "movie" ? [] : [counted("Movies", (r) => r.movies, 9, false)]),
    ...(view === "theatre" ? [] : [counted("Theatres", (r) => r.theatres, 9, false)]),
    counted("Shows", (r) => r.shows, 9),
    counted("Tickets sold", (r) => r.sold, 12),
    counted("Seats in those shows", (r) => r.seats, 13),
    {
      head: "Seats filled %", width: 11, format: '0.##"%"',
      value: (r, c) => {
        const pct = filledPct(r);
        // Tickets sold where the seats aren't set can't be in it, so then it's only the figure.
        return pct === null || r.seated !== r.sold ? pct : { formula: `ROUND(${c("Tickets sold")}*100/${c("Seats in those shows")},1)`, result: pct };
      },
    },
    amount("Ticket gross", (r) => r.gross, 16),
    amount("Ticket GST", (r) => r.ticketGst),
    amount("Ticket nett", (r) => r.nett, 16),
    amount("Canteen", (r) => r.canteen),
    amount("Canteen GST 5%", (r) => r.canteenGst),
    amount("Parking", (r) => r.parking),
    amount("Parking GST 18%", (r) => r.parkingGst),
    amount("Other income", (r) => r.other),
    formula("Total collected", (c) => `${c("Ticket gross")}+${c("Canteen")}+${c("Parking")}+${c("Other income")}`, (r) => r.collected, 17),
    formula("All GST", (c) => `${c("Ticket GST")}+${c("Canteen GST 5%")}+${c("Parking GST 18%")}`, (r) => r.gst),
    ...ONLINE_IN.map(([title, key]) => amount(title, (r) => r[key])),
    formula("Paid online", (c) => ONLINE_IN.map(([title]) => c(title)).join("+"), (r) => r.online, 15),
    formula("Cash", (c) => `${c("Total collected")}-${c("Paid online")}`, (r) => r.cash),
    counted("Not approved yet", (r) => r.waiting, 12),
  ];
}

const show = (day: string) => day.split("-").reverse().join("-");

function sheetFor(book: ExcelJS.Workbook, data: EveryView, view: View, rows: ReportRow[]) {
  const sheet = book.addWorksheet(`By ${VIEW_TITLE[view].toLowerCase()}`, { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
  const columns = columnsFor(view);
  const { ask, name } = data;
  const only = [ask.state, ask.region, name.theatre, name.movie].filter(Boolean).join(", ");
  sheet.getCell("A1").value = `By ${VIEW_TITLE[view].toLowerCase()}, ${show(ask.from)} to ${show(ask.to)}${only ? `, only ${only}` : ""}`;
  sheet.getCell("A1").font = { bold: true, size: 14 };
  sheet.getCell("A2").value = "Amounts include their GST, as entered. Ticket nett is less the GST and the maintenance charge.";
  sheet.getCell("A2").font = { italic: true, color: { argb: "FF7F7F7F" } };

  const letter = new Map(columns.map((c, i) => [c.head, sheet.getColumn(i + 1).letter]));
  const first = 4;
  const last = first + rows.length - 1;
  const put = (row: number, i: number, value: Value, look: { bold?: boolean; fill?: string; format?: string } = {}) => {
    const cell = sheet.getCell(row, i + 1);
    cell.value = value;
    cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
    if (look.format) cell.numFmt = look.format;
    if (look.bold) cell.font = { bold: true };
    if (look.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: look.fill } };
  };
  columns.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.width;
    put(3, i, c.head, { bold: true, fill: FILL.head });
    rows.forEach((r, n) => put(first + n, i, c.value(r, (head) => `${letter.get(head)}${first + n}`), { format: c.format }));
    if (!rows.length) return;
    const total = i === 0 ? "Total" : c.sum ? { formula: `SUM(${letter.get(c.head)}${first}:${letter.get(c.head)}${last})`, result: totalOf(c, rows) } : null;
    put(last + 1, i, total, { bold: true, fill: FILL.total, format: c.format });
  });
  sheet.getRow(3).alignment = { wrapText: true, vertical: "middle" };
  if (!rows.length) sheet.getCell("A4").value = "No shows on these days.";
}

/** A column's total, so the file reads right before Excel works the formulas out. */
function totalOf(c: Column, rows: ReportRow[]) {
  const n = rows.reduce((sum, r) => {
    const v = c.value(r, () => "");
    return sum + (typeof v === "number" ? v : v && typeof v === "object" ? v.result : 0);
  }, 0);
  return Math.round(n * 100) / 100;
}

export async function reportExcel(data: EveryView, first: View): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  // The view on the screen comes first.
  const views = [...data.views].sort((a, b) => (a.view === first ? -1 : b.view === first ? 1 : 0));
  for (const v of views) sheetFor(book, data, v.view, v.rows);
  return book.xlsx.writeBuffer() as unknown as Promise<ArrayBuffer>;
}
