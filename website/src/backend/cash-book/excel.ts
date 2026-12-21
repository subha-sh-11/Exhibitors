import ExcelJS from "exceljs";
import { MONEY_OUT } from "@/shared/cash";
import type { CashBook, CashDay } from "./book";

// A theatre's cash book as an Excel file: the book itself, line by line, then a row for each day.
// The sums are formulas, so a corrected number carries through.

const MONEY = '#,##0.00;[Red]-#,##0.00;"-"';
const DATE = "ddd dd-mm-yyyy";
const FILL = { head: "FFB4C6E7", opening: "FFF2F2F2", closing: "FFFFF2CC" };
const EDGE = { style: "thin", color: { argb: "FFBFBFBF" } } as const;
const at = (day: string) => new Date(`${day}T00:00:00Z`);
type Value = string | number | Date | null | { formula: string; result: number };

function put(row: ExcelJS.Row, values: Value[], look: { bold?: boolean; fill?: string } = {}) {
  values.forEach((value, i) => {
    const cell = row.getCell(i + 1);
    cell.value = value;
    cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
    if (value instanceof Date) cell.numFmt = DATE;
    else if (value !== null && typeof value !== "string") cell.numFmt = MONEY;
    if (look.bold) cell.font = { bold: true };
    if (look.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: look.fill } };
  });
}

function heading(sheet: ExcelJS.Worksheet, book: CashBook, heads: string[], widths: number[]) {
  const show = (day: string) => day.split("-").reverse().join("-");
  sheet.getCell("A1").value = `Cash book: ${book.theatre.name}, ${show(book.from)} to ${show(book.to)}`;
  sheet.getCell("A1").font = { bold: true, size: 14 };
  put(sheet.getRow(2), heads, { bold: true, fill: FILL.head });
  sheet.getRow(2).alignment = { wrapText: true, vertical: "middle" };
  widths.forEach((width, i) => (sheet.getColumn(i + 1).width = width));
}

/** Date, details, note, cash in, cash out, cash left, entered by. */
function bookSheet(sheet: ExcelJS.Worksheet, book: CashBook, days: CashDay[]) {
  heading(sheet, book, ["Date", "Details", "Note", "Cash in", "Cash out", "Cash left", "Entered by"], [17, 26, 40, 15, 15, 16, 18]);
  let row = 3;
  let left = book.total.opening;
  let first = true;
  const line = (date: string, details: string, note: string, amount: { in?: number; out?: number }, by = "") => {
    left = Math.round((left + (amount.in ?? 0) - (amount.out ?? 0)) * 100) / 100;
    put(sheet.getRow(row), [at(date), details, note, amount.in ?? null, amount.out ?? null, { formula: `F${row - 1}+D${row}-E${row}`, result: left }, by]);
    row++;
  };
  for (const d of days) {
    // The first day's opening is a number, and every later one is the closing just above it.
    put(sheet.getRow(row), [at(d.date), "Opening cash", null, null, null, first ? d.opening : { formula: `F${row - 1}`, result: d.opening }, null], { bold: true, fill: FILL.opening });
    first = false;
    row++;
    const shows = `${d.shows} ${d.shows === 1 ? "show" : "shows"}`;
    if (d.ticketTotal) line(d.date, "Tickets", shows, { in: d.ticketTotal });
    if (d.canteenTotal) line(d.date, "Canteen", "", { in: d.canteenTotal });
    if (d.parkingTotal) line(d.date, "Parking", "", { in: d.parkingTotal });
    if (d.otherTotal) line(d.date, "Other income", "", { in: d.otherTotal });
    if (d.online) line(d.date, "Less paid online", "Not cash, so taken off", { in: -d.online });
    for (const e of d.entries) line(d.date, e.title, e.note, { out: e.amount }, e.enteredBy);
    put(sheet.getRow(row), [at(d.date), "Closing cash", null, null, null, { formula: `F${row - 1}`, result: d.closing }, null], { bold: true, fill: FILL.closing });
    row++;
  }
  if (!days.length) sheet.getCell("A3").value = "No shows and no money out on these days.";
}

/** One row a day, with a column for each kind of money out, and their total. */
function daySheet(sheet: ExcelJS.Worksheet, book: CashBook, days: CashDay[]) {
  const heads = ["Date", "Shows", "Opening cash", "Tickets", "Canteen", "Parking", "Other income", "Total collected", "Paid online", "Cash in", ...MONEY_OUT.map((k) => k.title), "Total money out", "Closing cash"];
  heading(sheet, book, heads, [17, 8, ...heads.slice(2).map(() => 15)]);
  const letter = (n: number) => sheet.getColumn(n).letter;
  const [kinds, out, closing] = [11, 11 + MONEY_OUT.length, 12 + MONEY_OUT.length];
  days.forEach((d, i) => {
    const r = i + 3;
    const spent = MONEY_OUT.map((k) => d.entries.filter((e) => e.kind === k.key).reduce((n, e) => n + e.amount, 0));
    put(sheet.getRow(r), [
      at(d.date),
      d.shows,
      i ? { formula: `${letter(closing)}${r - 1}`, result: d.opening } : d.opening,
      d.ticketTotal,
      d.canteenTotal,
      d.parkingTotal,
      d.otherTotal,
      { formula: `SUM(D${r}:G${r})`, result: d.collected },
      d.online,
      { formula: `H${r}-I${r}`, result: d.cashIn },
      ...spent,
      { formula: `SUM(${letter(kinds)}${r}:${letter(out - 1)}${r})`, result: d.moneyOut },
      { formula: `C${r}+J${r}-${letter(out)}${r}`, result: d.closing },
    ]);
    sheet.getRow(r).getCell(2).numFmt = "0";
  });
  if (!days.length) return;
  const last = days.length + 2;
  const row = sheet.getRow(last + 1);
  const total = (n: number, result: number) => ({ formula: `SUM(${letter(n)}3:${letter(n)}${last})`, result });
  const sum = (of: (d: CashDay) => number) => Math.round(days.reduce((n, d) => n + of(d), 0) * 100) / 100;
  put(
    row,
    [
      "Total",
      total(2, sum((d) => d.shows)),
      { formula: "C3", result: book.total.opening },
      total(4, sum((d) => d.ticketTotal)),
      total(5, sum((d) => d.canteenTotal)),
      total(6, sum((d) => d.parkingTotal)),
      total(7, sum((d) => d.otherTotal)),
      total(8, book.total.collected),
      total(9, book.total.online),
      total(10, book.total.cashIn),
      ...MONEY_OUT.map((k, i) => total(kinds + i, sum((d) => d.entries.reduce((n, e) => n + (e.kind === k.key ? e.amount : 0), 0)))),
      total(out, book.total.moneyOut),
      { formula: `${letter(closing)}${last}`, result: book.total.closing },
    ],
    { bold: true, fill: FILL.closing }
  );
  row.getCell(2).numFmt = "0";
}

export async function cashBookExcel(book: CashBook): Promise<ArrayBuffer> {
  const days = [...book.days].reverse();
  const file = new ExcelJS.Workbook();
  const page = (landscape: boolean) => ({
    views: [{ state: "frozen" as const, ySplit: 2 }],
    pageSetup: { orientation: landscape ? ("landscape" as const) : ("portrait" as const), paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:2" },
  });
  bookSheet(file.addWorksheet("Cash book", page(false)), book, days);
  daySheet(file.addWorksheet("Day by day", page(true)), book, days);
  return file.xlsx.writeBuffer() as unknown as Promise<ArrayBuffer>;
}
