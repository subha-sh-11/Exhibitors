import ExcelJS from "exceljs";
import { INDIAN_MONEY } from "@/shared/indian-numbers";
import { KINDS } from "@/shared/canteen";
import type { CanteenReport } from "./report";
import { addSheetTabs } from "./sheet";

// The canteen book as an Excel file. One theatre starts with its canteen sheet (sheet.ts). Then by theatre, by item, every item's day, and every purchase.
// Worked-out cells are formulas, so a number corrected by hand carries through.

const MONEY = INDIAN_MONEY;
const QTY = '#,##0.##;[Red]-#,##0.##;"-"';
const FILL = { head: "FFB4C6E7", total: "FFFFF2CC" };
const EDGE = { style: "thin", color: { argb: "FFBFBFBF" } } as const;

type Value = string | number | null | { formula: string; result: number };
type Column<R> = {
  head: string;
  width: number;
  format?: string;
  /** Added up in the total row. */
  sum?: boolean;
  value: (r: R, cell: (head: string) => string) => Value;
};

const text = <R>(head: string, width: number, pick: (r: R) => string): Column<R> => ({ head, width, value: pick });
const qty = <R>(head: string, pick: (r: R) => number, sum = false): Column<R> => ({ head, width: 11, format: QTY, sum, value: pick });
const money = <R>(head: string, pick: (r: R) => number, sum = true, width = 14): Column<R> => ({ head, width, format: MONEY, sum, value: pick });
const formula = <R>(head: string, format: string, of: (c: (head: string) => string) => string, result: (r: R) => number, sum = false): Column<R> => ({
  head,
  width: 13,
  format,
  sum,
  value: (r, c) => ({ formula: of(c), result: result(r) }),
});

const show = (day: string) => day.split("-").reverse().join("-");

function sheet<R>(book: ExcelJS.Workbook, name: string, title: string, note: string, columns: Column<R>[], rows: R[], empty: string) {
  const ws = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 3 }] });
  ws.getCell("A1").value = title;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = note;
  ws.getCell("A2").font = { italic: true, color: { argb: "FF7F7F7F" } };
  const letter = new Map(columns.map((c, i) => [c.head, ws.getColumn(i + 1).letter]));
  const first = 4;
  const last = first + rows.length - 1;
  const put = (row: number, i: number, value: Value, look: { bold?: boolean; fill?: string; format?: string } = {}) => {
    const cell = ws.getCell(row, i + 1);
    cell.value = value;
    cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
    if (look.format) cell.numFmt = look.format;
    if (look.bold) cell.font = { bold: true };
    if (look.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: look.fill } };
  };
  const anySum = columns.some((c) => c.sum);
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
    put(3, i, c.head, { bold: true, fill: FILL.head });
    rows.forEach((r, n) => put(first + n, i, c.value(r, (head) => `${letter.get(head)}${first + n}`), { format: c.format }));
    if (!rows.length || !anySum) return;
    const total = i === 0 ? "Total" : c.sum ? { formula: `SUM(${letter.get(c.head)}${first}:${letter.get(c.head)}${last})`, result: totalOf(c, rows) } : null;
    put(last + 1, i, total, { bold: true, fill: FILL.total, format: c.format });
  });
  ws.getRow(3).alignment = { wrapText: true, vertical: "middle" };
  if (!rows.length) ws.getCell("A4").value = empty;
}

/** A column's total, so the file reads right before Excel works the formulas out. */
function totalOf<R>(c: Column<R>, rows: R[]) {
  const n = rows.reduce((sum, r) => {
    const v = c.value(r, () => "");
    return sum + (typeof v === "number" ? v : v && typeof v === "object" ? v.result : 0);
  }, 0);
  return Math.round(n * 100) / 100;
}

export async function canteenExcel(data: CanteenReport): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  const { ask } = data;
  const name = ask.theatreId ? data.rows[0]?.name : [ask.state, ask.region].filter(Boolean).join(", ");
  const days = `${show(ask.from)} to ${show(ask.to)}${name ? `, only ${name}` : ""}`;
  const atCost = "Wastage, missing stock and stock left are at what each item cost: all that was paid for it, over how many were bought.";
  const nameOf = new Map(data.rows.map((t) => [t.id, t.name]));

  if (ask.theatreId) addSheetTabs(book, data, data.rows[0]?.name ?? "Canteen");

  type T = CanteenReport["rows"][number];
  sheet<T>(
    book,
    "By theatre",
    `Canteen by theatre, ${days}`,
    atCost,
    [
      text("Theatre", 28, (r) => r.name),
      text("Place", 16, (r) => r.place),
      text("Region", 16, (r) => r.region),
      qty("Items", (r) => r.items),
      qty("Days saved", (r) => r.daysSaved),
      money("Bought ₹", (r) => r.bought),
      money("Sales ₹", (r) => r.sales),
      qty("Audience", (r) => r.audience),
      money("Per head ₹", (r) => r.perHead ?? 0, false, 12),
      money("Wastage ₹", (r) => r.wastedValue),
      money("Missing ₹", (r) => r.missingValue),
      money("Stock left ₹", (r) => r.leftValue),
    ],
    data.rows,
    "No canteen on these days."
  );

  type I = CanteenReport["items"][number];
  sheet<I>(
    book,
    "By item",
    `Canteen by item, ${days}`,
    "Opening is the stock on the first day, before anything was bought or sold. Closing is the stock at the end of the last day.",
    [
      text("Theatre", 24, (r) => nameOf.get(r.theatreId) ?? ""),
      text("Item", 22, (r) => r.name + (r.removed ? " (removed)" : "")),
      text("Kind", 16, (r) => KINDS.find((k) => k.key === r.kind)?.title ?? ""),
      text("Unit", 9, (r) => r.unit),
      qty("Opening", (r) => r.opening),
      qty("Received", (r) => r.bought),
      qty("Sold", (r) => r.sold),
      qty("Used", (r) => r.used),
      qty("Wasted", (r) => r.wasted),
      qty("Missing", (r) => r.missing),
      qty("Closing", (r) => r.closing),
      money("Cost of one", (r) => r.cost, false, 12),
      money("Bought ₹", (r) => r.boughtAmount),
      money("Sales ₹", (r) => r.sales),
      formula("Wastage ₹", MONEY, (c) => `ROUND(${c("Wasted")}*${c("Cost of one")},2)`, (r) => r.wastedValue, true),
      formula("Stock left ₹", MONEY, (c) => `ROUND(${c("Closing")}*${c("Cost of one")},2)`, (r) => r.leftValue, true),
    ],
    data.items,
    "No items on these days."
  );

  type D = CanteenReport["days"][number];
  sheet<D>(
    book,
    "Stock by day",
    `Canteen stock by day, ${days}`,
    "Should be left is the opening and what was received, less what was sold, used and wasted. Used is raw material that went into what was sold. Counted is filled only when the count was different.",
    [
      text("Date", 12, (r) => show(r.date)),
      text("Theatre", 24, (r) => r.theatre),
      text("Item", 22, (r) => r.name),
      text("Unit", 9, (r) => r.unit),
      qty("Opening", (r) => r.opening),
      qty("Received", (r) => r.bought),
      qty("Sold", (r) => r.sold),
      qty("Used", (r) => r.used),
      qty("Wasted", (r) => r.wasted),
      formula("Should be left", QTY, (c) => `${c("Opening")}+${c("Received")}-${c("Sold")}-${c("Used")}-${c("Wasted")}`, (r) => r.expected),
      { head: "Counted", width: 11, format: QTY, value: (r) => r.counted },
      formula("Difference", QTY, (c) => `IF(${c("Counted")}="",0,${c("Counted")}-${c("Should be left")})`, (r) => r.difference),
      formula("Closing", QTY, (c) => `IF(${c("Counted")}="",${c("Should be left")},${c("Counted")})`, (r) => r.closing),
      money("Price of one", (r) => r.price, false, 12),
      formula("Sales ₹", MONEY, (c) => `ROUND(${c("Sold")}*${c("Price of one")},2)`, (r) => r.sales, true),
      text("Saved", 8, (r) => (r.saved ? "Yes" : "No")),
    ],
    data.days,
    "Nothing was saved on these days."
  );

  type P = CanteenReport["purchases"][number];
  sheet<P>(
    book,
    "Purchases",
    `Canteen purchases, ${days}`,
    "Rate is what was paid, over how many. Nothing paid means it came without a bill.",
    [
      text("Date", 12, (r) => show(r.date)),
      text("Theatre", 24, (r) => r.theatre),
      text("Item", 22, (r) => r.item),
      qty("How many", (r) => r.qty),
      text("Unit", 9, (r) => r.unit),
      money("Paid ₹", (r) => r.amount),
      formula("Rate ₹", MONEY, (c) => `ROUND(${c("Paid ₹")}/${c("How many")},2)`, (r) => Math.round((r.amount / r.qty) * 100) / 100),
      text("Description", 34, (r) => r.note),
      text("Entered by", 18, (r) => r.enteredBy),
    ],
    data.purchases,
    "Nothing was bought on these days."
  );

  return book.xlsx.writeBuffer() as unknown as Promise<ArrayBuffer>;
}
