import type ExcelJS from "exceljs";
import { gridOf } from "@/shared/canteen-grid";
import { VEHICLES } from "@/shared/lines";
import { INDIAN_MONEY } from "@/shared/indian-numbers";
import { round2 } from "@/shared/money";
import type { CanteenReport } from "./report";

// One theatre's canteen laid out as the company's own workbook ("CANTEEN-Sheet NATRAJ"): Receiving, Sale, Fresh
// food, Closing stock and Parking, a row for each day and a column for each item. As there, the totals and the closing
// stock are formulas over the other tabs, so a number corrected by hand carries through.

const QTY = '#,##0.##;[Red]-#,##0.##;"-"';
const EDGE = { style: "thin", color: { argb: "FFBFBFBF" } } as const;
const HEAD = "FFB4C6E7";
const TOTAL = "FFFFF2CC";
type Cell = string | number | null | { formula: string; result: number };

export function addSheetTabs(book: ExcelJS.Workbook, data: CanteenReport, title: string) {
  const { items } = data;
  const rows = gridOf(items, data.days, data.audience);
  const first = 4;
  const last = first + rows.length - 1;
  const sold = items.filter((i) => i.kind !== "raw");
  const fresh = items.filter((i) => i.kind === "fresh");
  const kept = items.filter((i) => i.kind !== "fresh");
  const letter = (n: number) => (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
  /** Each item's column on the Receiving and Sale tabs. */
  const inCol = new Map(items.map((i, n) => [i.itemId, letter(n + 2)]));
  const saleCol = new Map(sold.map((i, n) => [i.itemId, letter(n + 2)]));

  const tab = (name: string, heads: string[], body: (Cell | Date)[][], formats: string[], foot?: Cell[]) => {
    const last = first + body.length - 1;
    const ws = book.addWorksheet(name, { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
    ws.getCell("A1").value = `${title} · ${name}`;
    ws.getCell("A1").font = { bold: true, size: 14 };
    const put = (row: number, col: number, value: Cell | Date, format: string, fill?: string) => {
      const cell = ws.getCell(row, col);
      cell.value = value as ExcelJS.CellValue;
      cell.numFmt = format;
      cell.border = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };
      if (!fill) return;
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    };
    heads.forEach((h, n) => {
      ws.getColumn(n + 1).width = n ? 12 : 13;
      put(3, n + 1, h, "@", HEAD);
    });
    ws.getRow(3).alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    ws.getRow(3).height = 48;
    body.forEach((r, i) => r.forEach((v, n) => put(first + i, n + 1, v, n ? formats[n - 1] : "dd-mm-yyyy")));
    if (foot && body.length) foot.forEach((v, n) => put(last + 1, n + 1, v, n ? formats[n - 1] : "@", TOTAL));
    if (!body.length) ws.getCell("A4").value = "Nothing was saved on these days.";
    return ws;
  };
  const day = (date: string) => new Date(`${date}T00:00:00Z`);
  const sumOf = (col: string, result: number): Cell => ({ formula: `SUM(${col}${first}:${col}${last})`, result: Math.round(result * 1e4) / 1e4 });
  const add = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + pick(r), 0);

  tab(
    "Receiving",
    ["Date", ...items.map((i) => `${i.name} (${i.unit})`)],
    rows.map((r) => [day(r.date), ...items.map((i) => r.days.get(i.itemId)?.bought || null)]),
    items.map(() => QTY),
    ["Total", ...items.map((i) => sumOf(inCol.get(i.itemId)!, add((r) => r.days.get(i.itemId)?.bought ?? 0)))]
  );

  const total = letter(sold.length + 2);
  const heads = letter(sold.length + 3);
  const sales = add((r) => r.sales);
  const audience = add((r) => r.audience);
  tab(
    "Sale",
    ["Date", ...sold.map((i) => `${i.name}${i.price ? ` @ ₹${i.price}` : ""}`), "TOTAL ₹", "AUDIENCE", "SPEND PER HEAD"],
    rows.map((r, n) => {
      const at = first + n;
      // The price of that day is in the row's own formula, so a price that changed leaves the days before alone.
      const parts = sold.flatMap((i) => (r.days.get(i.itemId)?.sold ? [`${saleCol.get(i.itemId)}${at}*${r.days.get(i.itemId)!.price}`] : []));
      return [
        day(r.date),
        ...sold.map((i) => r.days.get(i.itemId)?.sold || null),
        parts.length ? { formula: parts.join("+"), result: r.sales } : 0,
        r.audience || null,
        { formula: `IF(N(${heads}${at})=0,0,${total}${at}/${heads}${at})`, result: r.audience ? round2(r.sales / r.audience) : 0 },
      ];
    }),
    [...sold.map(() => QTY), INDIAN_MONEY, QTY, INDIAN_MONEY],
    [
      "Total",
      ...sold.map((i) => sumOf(saleCol.get(i.itemId)!, add((r) => r.days.get(i.itemId)?.sold ?? 0))),
      sumOf(total, sales),
      sumOf(heads, audience),
      // Days with no audience entered are left out, so they don't push it up.
      {
        formula: `IF(${heads}${last + 1}=0,0,SUMIF(${heads}${first}:${heads}${last},">0",${total}${first}:${total}${last})/${heads}${last + 1})`,
        result: audience ? round2(add((r) => (r.audience ? r.sales : 0)) / audience) : 0,
      },
    ]
  );

  if (fresh.length) {
    tab(
      "Fresh food",
      ["Date", ...fresh.flatMap((i) => [`${i.name} RECEIVED`, `${i.name} SOLD`, `${i.name} DUMPED`])],
      rows.map((r, n) => [
        day(r.date),
        ...fresh.flatMap((i, k): Cell[] => {
          const d = r.days.get(i.itemId);
          const [got, went] = [letter(k * 3 + 2), letter(k * 3 + 3)].map((c) => `${c}${first + n}`);
          const at = first + n;
          // Stock carried in from before the item was fresh food is dumped with the rest.
          const extra = d?.opening ? `+${d.opening}` : "";
          return [
            { formula: `Receiving!${inCol.get(i.itemId)}${at}+0`, result: d?.bought ?? 0 },
            { formula: `Sale!${saleCol.get(i.itemId)}${at}+0`, result: d?.sold ?? 0 },
            d && !d.saved ? 0 : { formula: `${got}-${went}${extra}`, result: d?.wasted ?? 0 },
          ];
        }),
      ]),
      fresh.flatMap(() => [QTY, QTY, QTY]),
      [
        "Total",
        ...fresh.flatMap((i, k) => [
          sumOf(letter(k * 3 + 2), add((r) => r.days.get(i.itemId)?.bought ?? 0)),
          sumOf(letter(k * 3 + 3), add((r) => r.days.get(i.itemId)?.sold ?? 0)),
          sumOf(letter(k * 3 + 4), add((r) => r.days.get(i.itemId)?.wasted ?? 0)),
        ]),
      ]
    );
  }

  const closing = tab(
    "Closing stock",
    ["Date", ...kept.map((i) => `${i.name} (${i.unit})`)],
    rows.map((r, n) => [
      day(r.date),
      ...kept.map((i, k): Cell => {
        const at = first + n;
        const d = r.days.get(i.itemId);
        const result = r.closing.get(i.itemId) ?? 0;
        // A count replaces the working, as typing over the cell would.
        if (d && d.counted !== null) return d.counted;
        const before = rows[n - 1]?.closing.get(i.itemId) ?? i.opening;
        const opening = d && Math.abs(d.opening - before) > 1e-6 ? String(d.opening) : n ? `${letter(k + 2)}${at - 1}` : String(before);
        const parts = [opening, `+Receiving!${inCol.get(i.itemId)}${at}`];
        if (i.kind !== "raw") parts.push(`-Sale!${saleCol.get(i.itemId)}${at}`);
        for (const [id, s] of r.days) if (s.madeFrom === i.itemId && s.makes && s.sold) parts.push(`-Sale!${saleCol.get(id)}${at}/${s.makes}`);
        if (d?.wasted) parts.push(`-${d.wasted}`);
        return { formula: parts.join(""), result };
      }),
    ]),
    kept.map(() => QTY)
  );
  closing.getCell("A2").value = "The day before's closing, plus what was received, less what was sold, used and wasted. A plain number is one the manager counted.";
  closing.getCell("A2").font = { italic: true, color: { argb: "FF7F7F7F" } };

  // Parking: each show's vehicles and amount, then the day's.
  const { parking } = data;
  if (!parking.length) return;
  const dates = [...new Set(parking.map((p) => p.date))].sort();
  const shows = [...new Set([...parking].sort((a, b) => a.time.localeCompare(b.time)).map((p) => p.label))];
  const wide = VEHICLES.length + 1;
  /** A column by the show it's under, or shows.length for the day's total, and its place there. */
  const col = (show: number, i: number) => letter(show * wide + i + 2);
  const end = col(shows.length + 1, 0);
  const foot = first + dates.length;
  const sumDown = (c: string, result: number): Cell => ({ formula: `SUM(${c}${first}:${c}${foot - 1})`, result: round2(result) });
  const admits = dates.reduce((n, d) => n + (data.audience[d] ?? 0), 0);
  const took = parking.reduce((n, p) => n + p.amount, 0);
  tab(
    "Parking",
    ["Date", ...[...shows, "ALL SHOWS"].flatMap((s) => [...VEHICLES.map((v) => `${s} ${v.title.toUpperCase()}`), `${s} ₹`]), "ADMITS", "PER HEAD"],
    dates.map((date, n) => {
      const at = first + n;
      const on = parking.filter((p) => p.date === date);
      const amount = on.reduce((m, p) => m + p.amount, 0);
      const people = data.audience[date] ?? 0;
      return [
        day(date),
        ...shows.flatMap((label, s): Cell[] => {
          const p = on.find((x) => x.label === label);
          if (!p) return [...VEHICLES.map(() => null), 0];
          const parts = VEHICLES.flatMap((v, i) => (p[v.key] ? [`${col(s, i)}${at}*${p.rates[v.key]}`] : []));
          return [...VEHICLES.map((v) => p[v.key] || null), p.mixed || !parts.length ? p.amount : { formula: parts.join("+"), result: p.amount }];
        }),
        ...VEHICLES.map((v, i): Cell => ({ formula: shows.map((_, s) => `${col(s, i)}${at}`).join("+"), result: on.reduce((m, p) => m + p[v.key], 0) })),
        { formula: shows.map((_, s) => `${col(s, wide - 1)}${at}`).join("+"), result: round2(amount) },
        people || null,
        { formula: `IF(N(${end}${at})=0,0,${col(shows.length, wide - 1)}${at}/${end}${at})`, result: people ? round2(amount / people) : 0 },
      ];
    }),
    [...[...shows, ""].flatMap(() => [...VEHICLES.map(() => QTY), INDIAN_MONEY]), QTY, INDIAN_MONEY],
    [
      "Total",
      ...[...shows, null].flatMap((label, s) => {
        const mine = parking.filter((p) => label === null || p.label === label);
        return [
          ...VEHICLES.map((v, i) => sumDown(col(s, i), mine.reduce((m, p) => m + p[v.key], 0))),
          sumDown(col(s, wide - 1), mine.reduce((m, p) => m + p.amount, 0)),
        ];
      }),
      sumDown(end, admits),
      { formula: `IF(${end}${foot}=0,0,${col(shows.length, wide - 1)}${foot}/${end}${foot})`, result: admits ? round2(took / admits) : 0 },
    ]
  );
}
