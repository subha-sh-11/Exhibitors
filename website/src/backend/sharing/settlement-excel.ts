import ExcelJS from "exceljs";
import { isoDate } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { getMovie } from "@/backend/movies";
import { listTheatres } from "@/backend/theatres";
import { INDIAN_COUNT, INDIAN_MONEY } from "@/shared/indian-numbers";
import { round2 } from "@/shared/money";
import { REGIONS } from "@/shared/regions";
import { sharesOfMovies, type SharedShow } from "./store";

// What each distributor is owed for a movie: distributor, then area, then week or block of shows, then
// theatre, with the shows, the net and the two shares. It reads the same rules the daily report does.

export type SettlementLine = {
  distributor: string;
  region: string;
  /** "Week 2", "Shows 29–56". */
  period: string;
  order: number;
  theatre: string;
  screen: string;
  first: string;
  last: string;
  shows: number;
  net: number;
  rule: string;
  pct: number | null;
  distributorAmt: number | null;
  svcAmt: number | null;
  settled: boolean;
  note: string;
};

/** A movie's shows between two days, a line for each screen's week or block. */
export async function settlementLines(movieId: string, fromAsked: string | null, toAsked: string | null) {
  const movie = await getMovie(movieId);
  const [from, to] = [fromAsked ? isoDate(fromAsked) : null, toAsked ? isoDate(toAsked) : null];
  if (from && to && from > to) throw new Problem("The first day can't be after the last.");
  const [shared, theatres] = await Promise.all([sharesOfMovies([movieId]), listTheatres({ withDeleted: true })]);
  const theatreOf = new Map(theatres.map((t) => [t.id, t]));
  const groups = new Map<string, SharedShow[]>();
  for (const s of shared) {
    if ((from && s.row.day < from) || (to && s.row.day > to)) continue;
    const key = [s.share.distributorId, s.row.screen_id, s.share.ruleId, s.share.period].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }
  const lines = [...groups.values()].map((g): SettlementLine => {
    const [{ row, share }] = g;
    const theatre = theatreOf.get(row.theatre_id);
    const days = g.map((s) => s.row.day).sort();
    const sum = (pick: (s: SharedShow) => number | null) => (g.some((s) => pick(s) === null) ? null : round2(g.reduce((n, s) => n + pick(s)!, 0)));
    return {
      distributor: share.distributor || "No distributor set",
      region: theatre?.region ?? "",
      period: share.periodLabel || "No rule",
      order: share.period ?? 0,
      theatre: theatre ? [theatre.name, theatre.centre].filter(Boolean).join(", ") : row.theatre_id,
      screen: theatre && theatre.screens.length > 1 ? row.screen_name : "",
      first: days[0],
      last: days[days.length - 1],
      shows: g.length,
      net: round2(g.reduce((n, s) => n + s.net, 0)),
      rule: share.rule,
      pct: share.pct,
      distributorAmt: sum((s) => s.share.distributorAmt),
      svcAmt: sum((s) => s.share.svcAmt),
      settled: g.every((s) => s.share.settled),
      note: share.note,
    };
  });
  const place = (region: string) => (REGIONS as readonly string[]).indexOf(region);
  lines.sort(
    (a, b) =>
      a.distributor.localeCompare(b.distributor) || place(a.region) - place(b.region) || a.order - b.order || a.period.localeCompare(b.period) ||
      a.theatre.localeCompare(b.theatre) || a.screen.localeCompare(b.screen)
  );
  return { movie, from, to, lines };
}
export type Settlement = Awaited<ReturnType<typeof settlementLines>>;

const EDGE = { style: "thin", color: { argb: "FFBFBFBF" } } as const;
const FILL = { head: "FFB4C6E7", area: "FFDDEBF7", distributor: "FFFFF2CC", total: "FFC6E0B4" };
const HEADS: [string, number, string?][] = [
  ["Distributor", 22], ["Area", 16], ["Week or shows", 16], ["Theatre", 30], ["Screen", 14], ["From", 12], ["To", 12],
  ["Shows", 8, INDIAN_COUNT], ["Net (no GST, no mc)", 18, INDIAN_MONEY], ["Terms", 34], ["Distributor %", 13, '0.##"%"'],
  ["Distributor ₹", 16, INDIAN_MONEY], ["SVC ₹", 16, INDIAN_MONEY], ["Settled", 9], ["How it was worked out", 70],
];
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

export async function settlementExcel({ movie, from, to, lines }: Settlement): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Settlement", { views: [{ state: "frozen", ySplit: 3 }], pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToHeight: 0 } });
  sheet.getCell(1, 1).value = `Distributor settlement: ${movie.name}${from || to ? `, ${from ?? "the start"} to ${to ?? "today"}` : ", all days"}`;
  sheet.getCell(1, 1).font = { bold: true, size: 13 };
  sheet.getCell(2, 1).value = "Only settled lines are in the totals. A block of shows or a week still running is settled once it's complete.";
  HEADS.forEach(([head, width], i) => {
    sheet.getColumn(i + 1).width = width;
    const cell = sheet.getCell(3, i + 1);
    cell.value = head;
    cell.font = { bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL.head } };
    cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
  });
  let at = 4;
  const put = (values: (string | number | Date | null)[], fill?: string) => {
    values.forEach((v, i) => {
      const cell = sheet.getCell(at, i + 1);
      cell.value = v;
      cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
      const format = HEADS[i][2] ?? (v instanceof Date ? "dd-mm-yyyy" : undefined);
      if (format) cell.numFmt = format;
      if (fill) {
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      }
      if (i === HEADS.length - 1) cell.alignment = { wrapText: true, vertical: "top" };
    });
    at += 1;
  };
  const total = (label: string[], of: SettlementLine[], fill: string) => {
    const settled = of.filter((l) => l.settled);
    const add = (pick: (l: SettlementLine) => number | null) => round2(settled.reduce((n, l) => n + (pick(l) ?? 0), 0));
    const waiting = of.length - settled.length;
    put(
      [label[0], label[1], label[2], null, null, null, null, of.reduce((n, l) => n + l.shows, 0), round2(of.reduce((n, l) => n + l.net, 0)), null, null,
        add((l) => l.distributorAmt), add((l) => l.svcAmt), null, waiting ? `${waiting} ${waiting === 1 ? "line isn't" : "lines aren't"} settled yet and ${waiting === 1 ? "isn't" : "aren't"} in these two totals` : null],
      fill
    );
  };
  const by = <T,>(list: T[], key: (x: T) => string) => {
    const out = new Map<string, T[]>();
    for (const x of list) out.set(key(x), [...(out.get(key(x)) ?? []), x]);
    return [...out.entries()];
  };
  for (const [distributor, theirs] of by(lines, (l) => l.distributor)) {
    for (const [region, there] of by(theirs, (l) => l.region)) {
      for (const l of there) {
        put([l.distributor, l.region, l.period, l.theatre, l.screen || null, day(l.first), day(l.last), l.shows, l.net, l.rule || null, l.pct, l.distributorAmt, l.svcAmt, l.settled ? "Yes" : "Not yet", l.note]);
      }
      total([distributor, region, "Area total"], there, FILL.area);
    }
    total([distributor, "All areas", "Distributor total"], theirs, FILL.distributor);
  }
  if (lines.length) total(["All distributors", "", "Total"], lines, FILL.total);
  else put(["No shows of this movie in these days.", ...Array(HEADS.length - 1).fill(null)]);
  return book.xlsx.writeBuffer() as unknown as Promise<ArrayBuffer>;
}
