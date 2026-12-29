import { round2 } from "./money.ts";

// A theatre's canteen laid out as its own Excel sheet: a row for each day and a column for each item.
// The admin page and the Excel file both draw it from here.

export type GridItem = { itemId: string; name: string; unit: string; price: number; kind: string; opening: number };
export type GridDay = { date: string; itemId: string; opening: number; bought: number; sold: number; wasted: number; closing: number; difference: number; sales: number };
export type GridRow<D> = { date: string; days: Map<string, D>; closing: Map<string, number>; sales: number; audience: number };

/** Every day from the first with anything to the last, oldest first. closing carries over a day with nothing on it. */
export function gridOf<D extends GridDay>(items: GridItem[], days: D[], audience: Record<string, number>): GridRow<D>[] {
  const byDate = new Map<string, D[]>();
  for (const d of days) byDate.set(d.date, [...(byDate.get(d.date) ?? []), d]);
  const dates = [...byDate.keys()].sort();
  const left = new Map(items.map((i) => [i.itemId, i.opening]));
  const out: GridRow<D>[] = [];
  if (!dates.length) return out;
  for (let day = new Date(`${dates[0]}T12:00:00Z`); ; day = new Date(day.getTime() + 86_400_000)) {
    const date = day.toISOString().slice(0, 10);
    if (date > dates[dates.length - 1]) return out;
    const list = byDate.get(date) ?? [];
    for (const d of list) left.set(d.itemId, d.closing);
    out.push({
      date,
      days: new Map(list.map((d) => [d.itemId, d])),
      closing: new Map(left),
      sales: round2(list.reduce((n, d) => n + d.sales, 0)),
      audience: audience[date] ?? 0,
    });
  }
}
