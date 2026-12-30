import ExcelJS from "exceljs";
import { INDIAN_COUNT, INDIAN_MONEY_DASH } from "@/shared/indian-numbers";
import { CANTEEN_GST, gstIn, MC_GST, PARKING_GST, ticketGstRate, ticketTax, type TicketTax } from "@/shared/gst";
import { lineAmount } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { filledPct } from "@/shared/seats";
import type { ReportShow } from "./rows";

// The office's daily Excel: a row for each show and a column for each ticket rate sold that day, then
// maintenance charge (mc), GST, sharing and the other collections. The sums are formulas, as in the
// sheet the office kept by hand, so a corrected count carries through.

const COLORS = {
  five: "FFDDEBF7",
  eighteen: "FFFFF2CC",
  sum: "FFFFFF00",
  total: "FFB4C6E7",
  basic: "FF8EA9DB",
  without: "FFBFBFBF",
  withoutTotal: "FFFFE699",
  share: "FFC6E0B4",
  split: "FFFCE4D6",
};
/** Nothing shows as a dash, so the shows that sold stand out. */
const MONEY = INDIAN_MONEY_DASH;
const COUNT = '0;-0;"-"';
const WHOLE = INDIAN_COUNT;
const PERCENT = '0.##"%"';

type Rate = 5 | 18;
type Row = ReportShow & { tax: TicketTax; no: number };
/** cell("gross") is that column's cell in the same row, such as BN3. */
type CellOf = (key: string) => string;
type Value = string | number | Date | null | { formula: string; result: number };
type Column = {
  key: string;
  head: string | number;
  /** Written above the heading. */
  group?: string;
  fill?: string;
  width?: number;
  format?: string;
  /** Added up in the last row. */
  sum?: boolean;
  value: (r: Row, cell: CellOf) => Value;
};
type Look = Partial<Pick<Column, "group" | "width" | "format">>;

const clock = (time: string | null) => {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

const plain = (key: string, head: string, width: number, value: (r: Row) => Value, format?: string): Column => ({ key, head, width, value, format });
const amount = (key: string, head: string, value: (r: Row) => number, look: Look = {}): Column => ({
  key,
  head,
  format: MONEY,
  sum: true,
  value: (r) => value(r) || null,
  ...look,
});
const formula = (key: string, head: string, fill: string, of: (c: CellOf) => string, result: (r: Row) => number, look: Look = {}): Column => ({
  key,
  head,
  fill,
  format: MONEY,
  sum: true,
  value: (r, c) => ({ formula: of(c), result: result(r) }),
  ...look,
});

const side = (r: Row, rate: Rate) => (rate === 5 ? r.tax.five : r.tax.eighteen);
const fillOf = (rate: Rate) => (rate === 5 ? COLORS.five : COLORS.eighteen);
/** The GST inside a cell's amount. */
const gstOf = (cell: string, rate: number) => `ROUND(${cell}*${rate}/${100 + rate},2)`;

const soldAt = (r: Row, rate: Rate, price: number) =>
  ticketGstRate(price, r.sales.is3d) === rate ? r.sales.tickets.reduce((n, l) => n + (l.price === price ? (l.qty ?? 0) : 0), 0) : 0;
const canteenGst = (r: Row) => gstIn(r.sales.canteen, CANTEEN_GST);
const parkingGst = (r: Row) => gstIn(r.sales.parking, PARKING_GST);
const allGst = (r: Row) => round2(r.tax.gst + canteenGst(r) + parkingGst(r));

/** Tickets sold at each rate, then how many in all. */
const countColumns = (rate: Rate, prices: number[], group?: string): Column[] => [
  ...prices.map(
    (price, i): Column => ({
      key: `count${rate}-${price}`,
      head: price,
      group: i ? undefined : group,
      fill: fillOf(rate),
      width: 9,
      sum: true,
      value: (r) => soldAt(r, rate, price) || null,
    })
  ),
  formula(`count${rate}`, `${rate}% no of tkts`, COLORS.sum, (c) => sumOf(c, `count${rate}`, prices), (r) => side(r, rate).sold, { format: COUNT, width: 14 }),
];
/** What each rate's tickets came to, then all of them. */
const valueColumns = (rate: Rate, prices: number[], group?: string): Column[] => [
  ...prices.map((price, i) =>
    formula(
      `value${rate}-${price}`,
      `${price}-1`,
      fillOf(rate),
      (c) => `${c(`count${rate}-${price}`)}*${price}`,
      (r) => lineAmount(price, soldAt(r, rate, price)),
      { group: i ? undefined : group, width: 12 }
    )
  ),
  formula(`gross${rate}`, `${rate}% Gross collection`, COLORS.sum, (c) => sumOf(c, `value${rate}`, prices), (r) => side(r, rate).gross, { width: 21 }),
];
const sumOf = (c: CellOf, key: string, prices: number[]) =>
  prices.length ? `SUM(${c(`${key}-${prices[0]}`)}:${c(`${key}-${prices[prices.length - 1]}`)})` : "0";

const mcColumn = (rate: Rate): Column => ({
  key: `mc${rate}`,
  head: `${rate}% mc`,
  fill: fillOf(rate),
  format: MONEY,
  sum: true,
  value: (r, c) => {
    const s = side(r, rate);
    // A ticket cheaper than the charge has only its own price in it, so a plain count won't do.
    return round2(s.sold * r.sales.mc) === s.mc ? { formula: `${c(`count${rate}`)}*${r.sales.mc}`, result: s.mc } : s.mc;
  },
});

/** A GST column's two halves, to the paisa. CGST is what SGST leaves, so they always add up to it. */
const halves = (of: string, name: string, gst: (r: Row) => number, group?: string): Column[] => [
  formula(`${of}-s`, `${name} SGST`, COLORS.split, (c) => `ROUND(${c(of)}/2,2)`, (r) => round2(gst(r) / 2), { width: 18, group }),
  formula(`${of}-c`, `${name} CGST`, COLORS.split, (c) => `${c(of)}-${c(`${of}-s`)}`, (r) => round2(gst(r) - round2(gst(r) / 2)), { width: 18 }),
];

function columnsFor(rows: Row[]): Column[] {
  // Each rate once, under the GST it carries: a 3D show's cheap tickets come under 18%.
  const pricesAt = (rate: Rate) =>
    [
      ...new Set(
        rows.flatMap((r) => r.sales.tickets.filter((l) => l.qty && ticketGstRate(l.price ?? 0, r.sales.is3d) === rate).map((l) => l.price ?? 0))
      ),
    ].sort((a, b) => a - b);
  const [five, eighteen] = [pricesAt(5), pricesAt(18)];
  const next = (group: string) => (five.length ? undefined : group);

  return [
    plain("no", "S No", 6, (r) => r.no),
    plain("region", "Region", 16, (r) => r.region),
    plain("date", "Date", 12, (r) => new Date(`${r.date}T00:00:00Z`), "dd-mm-yyyy"),
    plain("area", "Area", 24, (r) => r.area),
    plain("theatre", "Theatre name", 24, (r) => r.theatre),
    plain("show", "show name", 16, (r) => r.show),
    plain("time", "Show Time", 11, (r) => clock(r.time)),
    // Whoever has the movie in this theatre's area, as set on the movie.
    plain("distributor", "Distributor Name", 20, (r) => r.share?.distributor || null),
    plain("others", "others-1", 12, () => null),
    plain("movie", "Movie Name", 20, (r) => r.movie),
    // Not added up: it's the screen's size, the same on each of its shows.
    plain("capacity", "Capacity (seats)", 16, (r) => r.seats || null, WHOLE),

    ...countColumns(5, five, "Rate"),
    ...countColumns(18, eighteen, next("Rate")),
    ...valueColumns(5, five, "Value"),
    ...valueColumns(18, eighteen, next("Value")),

    formula("tickets", "Total no of tkts", COLORS.total, (c) => `${c("count5")}+${c("count18")}`, (r) => r.tax.five.sold + r.tax.eighteen.sold, { format: COUNT, width: 16 }),
    {
      key: "filled", head: "Seats filled %", fill: COLORS.total, width: 14, format: PERCENT,
      value: (r, c) => {
        const pct = r.ran ? filledPct({ seats: r.seats, seated: r.tax.five.sold + r.tax.eighteen.sold }) : null;
        return pct === null ? null : { formula: `ROUND(${c("tickets")}*100/${c("capacity")},1)`, result: pct };
      },
    },
    formula("gross", "Total Gross Collection", COLORS.total, (c) => `${c("gross5")}+${c("gross18")}`, (r) => r.tax.gross, { width: 22 }),
    mcColumn(5),
    mcColumn(18),
    formula("mc", "Total mc", COLORS.total, (c) => `${c("mc5")}+${c("mc18")}`, (r) => round2(r.tax.five.mc + r.tax.eighteen.mc)),
    formula("wo5", "5% wo mc", COLORS.without, (c) => `${c("gross5")}-${c("mc5")}`, (r) => round2(r.tax.five.gross - r.tax.five.mc)),
    formula("wo18", "18% wo mc", COLORS.without, (c) => `${c("gross18")}-${c("mc18")}`, (r) => round2(r.tax.eighteen.gross - r.tax.eighteen.mc)),
    formula("wo", "total wo mc", COLORS.withoutTotal, (c) => `${c("wo5")}+${c("wo18")}`, (r) => round2(r.tax.gross - r.tax.five.mc - r.tax.eighteen.mc)),
    formula("basic5", "5% basic", COLORS.five, (c) => `${c("wo5")}-${c("gst5")}`, (r) => r.tax.five.basic),
    formula("basic18", "18% basic", COLORS.eighteen, (c) => `${c("wo18")}-${c("gst18")}`, (r) => r.tax.eighteen.basic),
    formula("basicMc", "mc-basic", COLORS.eighteen, (c) => `${c("mc")}-${c("gstMc")}`, (r) => r.tax.mcBasic),
    formula("basic", "total basic", COLORS.basic, (c) => `${c("basic5")}+${c("basic18")}+${c("basicMc")}`, (r) => round2(r.tax.nett + r.tax.mcBasic)),
    formula("gst5", "5% GST", COLORS.five, (c) => gstOf(c("wo5"), 5), (r) => r.tax.five.gst),
    formula("gst18", "18% GST", COLORS.eighteen, (c) => gstOf(c("wo18"), 18), (r) => r.tax.eighteen.gst),
    formula("gstMc", "mc-GST", COLORS.eighteen, (c) => gstOf(c("mc"), MC_GST), (r) => r.tax.mcGst),
    formula("gst", "total GST", COLORS.basic, (c) => `${c("gst5")}+${c("gst18")}+${c("gstMc")}`, (r) => r.tax.gst),

    // The shares come from the rules on the Terms page. With a %, the rupees are a formula on the net
    // (basic without mc), as the office's sheet has it. When the distributor gets the rent there's no %.
    {
      key: "pctSvc", head: "SVC", group: "Sharing %", fill: COLORS.share, format: PERCENT,
      value: (r, c) => (r.share?.pct == null ? null : { formula: `100-${c("pctDistributor")}`, result: round2(100 - r.share.pct) }),
    },
    { key: "pctDistributor", head: "Distributor", fill: COLORS.share, format: PERCENT, value: (r) => r.share?.pct ?? null },
    {
      key: "svc", head: "SVC", group: "Sharing ₹", fill: COLORS.share, format: MONEY, sum: true,
      value: (r, c) =>
        r.share?.svcAmt == null
          ? null
          : r.share.pct == null
            ? r.share.svcAmt
            : { formula: `${c("basic5")}+${c("basic18")}-${c("distributorPart")}`, result: r.share.svcAmt },
    },
    {
      key: "distributorPart", head: "Distributor", fill: COLORS.share, format: MONEY, sum: true,
      value: (r, c) =>
        r.share?.distributorAmt == null
          ? null
          : r.share.pct == null
            ? r.share.distributorAmt
            : { formula: `ROUND((${c("basic5")}+${c("basic18")})*${c("pctDistributor")}/100,2)`, result: r.share.distributorAmt },
    },
    { key: "terms", head: "Terms used", fill: COLORS.share, width: 60, value: (r) => (r.share ? [r.share.rule, r.share.note].filter(Boolean).join(" · ") : null) },
    // A screen on rent: the rent for its block of shows, and one show's part of it.
    { key: "rentBlock", head: "Rent (28 shows)", format: MONEY, width: 16, value: (r) => r.share?.rent ?? null },
    { key: "rentShow", head: "Rent per show", format: MONEY, width: 14, value: (r) => r.share?.rentShow ?? null },
    amount("canteen", "Canteen", (r) => r.sales.canteen),
    amount("parking", "Parking", (r) => r.sales.parking),
    amount("other", "Other income", (r) => r.sales.other, { width: 14 }),
    formula("all", "Total collection", COLORS.total, (c) => `${c("gross")}+${c("canteen")}+${c("parking")}+${c("other")}`, (r) => round2(r.tax.gross + r.sales.canteen + r.sales.parking + r.sales.other), { width: 17 }),
    // For the office to type in: nobody enters these in the app.
    amount("batta", "Rep Batta", () => 0),
    amount("publicity", "Publicity", () => 0),

    ...halves("gst5", "Tickets 2.5%", (r) => r.tax.five.gst, "SGST and CGST"),
    ...halves("gst18", "Tickets 9%", (r) => r.tax.eighteen.gst),
    ...halves("gstMc", "mc 9%", (r) => r.tax.mcGst),
    formula("canteenGst", "Canteen 5% GST", COLORS.split, (c) => gstOf(c("canteen"), CANTEEN_GST), canteenGst, { width: 17 }),
    ...halves("canteenGst", "Canteen 2.5%", canteenGst),
    formula("parkingGst", "Parking 18% GST", COLORS.split, (c) => gstOf(c("parking"), PARKING_GST), parkingGst, { width: 17 }),
    ...halves("parkingGst", "Parking 9%", parkingGst),
    formula("allGst", "All GST", COLORS.total, (c) => `${c("gst")}+${c("canteenGst")}+${c("parkingGst")}`, allGst),
    ...halves("allGst", "All", allGst),

    plain("is3d", "3D", 6, (r) => (r.sales.is3d ? "3D" : null)),
    plain("status", "Status", 26, (r) => r.status),
  ];
}

/** Headings are in rows 1 and 2, then the shows, then their total. */
const FIRST = 3;
const EDGE = { style: "thin" } as const;

export async function dailyExcel(shows: ReportShow[]): Promise<ArrayBuffer> {
  const rows: Row[] = shows.map((s, i) => ({ ...s, no: i + 1, tax: ticketTax(s.sales.tickets, s.sales.is3d, s.sales.mc) }));
  const columns = columnsFor(rows);
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Daily report", {
    views: [{ state: "frozen", xSplit: 6, ySplit: 2 }],
    // Printed, every page has the headings and which show each row is.
    pageSetup: { orientation: "landscape", paperSize: 9, scale: 60, printTitlesRow: "1:2", printTitlesColumn: "A:F" },
  });
  const letters = new Map(columns.map((c, i) => [c.key, sheet.getColumn(i + 1).letter]));
  const last = FIRST + rows.length - 1;

  columns.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.width ?? 13;
    const put = (row: number, value: Value, heading = false) => {
      const cell = sheet.getCell(row, i + 1);
      cell.value = value;
      cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
      if (row <= 2 || heading) cell.font = { bold: true };
      if (c.format && row > 2) cell.numFmt = c.format;
      if (c.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: c.fill } };
    };
    put(1, c.group ?? null);
    put(2, c.head);
    let total = 0;
    rows.forEach((r, n) => {
      const value = c.value(r, (key) => `${letters.get(key)}${FIRST + n}`);
      put(FIRST + n, value);
      if (typeof value === "number") total += value;
      else if (value && typeof value === "object" && "result" in value) total += value.result;
    });
    if (!rows.length) return;
    const letter = letters.get(c.key);
    put(last + 1, c.sum ? { formula: `SUM(${letter}${FIRST}:${letter}${last})`, result: round2(total) } : c.key === "theatre" ? "Total" : null, true);
  });
  if (rows.length) sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: last, column: columns.length } };
  return book.xlsx.writeBuffer() as unknown as Promise<ArrayBuffer>;
}
