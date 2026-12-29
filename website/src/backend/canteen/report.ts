import type { Ask } from "@/backend/reports/sums";
import { listTheatres } from "@/backend/theatres";
import { perHead } from "@/shared/canteen";
import { round2 } from "@/shared/money";
import { stateOf } from "@/shared/regions";
import { canteenAudience, canteenParking, canteenPurchases, canteenRows, closingBefore, type CanteenRow } from "./book";

// The canteen book for the admin: every theatre's canteen between two days, added up by theatre and by item,
// and day by day for one theatre. Wastage, missing stock and stock left are valued at what the item cost:
// everything paid for it so far, over how many were bought at a price.

const sum = <T>(list: T[], pick: (x: T) => number) => round2(list.reduce((n, x) => n + pick(x), 0));

export async function canteenReport(ask: Ask) {
  const all = await listTheatres({ withDeleted: true });
  const theatres = all.filter(
    (t) => (!ask.state || stateOf(t.region) === ask.state) && (!ask.region || t.region === ask.region) && (!ask.theatreId || t.id === ask.theatreId)
  );
  const ids = theatres.map((t) => t.id);
  const [{ items, rows, closing }, purchases, audiences, parking] = await Promise.all([
    canteenRows(ids, ask.to),
    canteenPurchases(ids, ask.from, ask.to),
    canteenAudience(ids, ask.from, ask.to),
    ask.theatreId ? canteenParking(ask.theatreId, ask.from, ask.to) : [],
  ]);

  const paid = new Map<string, { qty: number; amount: number }>();
  for (const r of rows) {
    const p = paid.get(r.itemId) ?? { qty: 0, amount: 0 };
    paid.set(r.itemId, { qty: p.qty + r.priced, amount: p.amount + r.boughtAmount });
  }
  const costOf = (itemId: string) => {
    const p = paid.get(itemId);
    return p?.qty ? round2(p.amount / p.qty) : 0;
  };

  const opening = closingBefore(rows, ask.from);
  const inRange = rows.filter((r) => r.date >= ask.from);
  const itemLines = items
    .map((i) => {
      const days = inRange.filter((r) => r.itemId === i.id);
      const cost = costOf(i.id);
      const missing = sum(days, (d) => Math.max(0, -d.difference));
      const left = closing.get(i.id) ?? 0;
      return {
        theatreId: i.theatreId,
        itemId: i.id,
        name: i.name,
        unit: i.unit,
        price: i.price,
        kind: i.kind,
        madeFrom: i.madeFrom,
        makes: i.makes,
        removed: i.removed,
        cost,
        opening: opening.get(i.id) ?? 0,
        bought: sum(days, (d) => d.bought),
        boughtAmount: sum(days, (d) => d.boughtAmount),
        sold: sum(days, (d) => d.sold),
        sales: sum(days, (d) => d.sales),
        used: sum(days, (d) => d.used),
        wasted: sum(days, (d) => d.wasted),
        wastedValue: round2(sum(days, (d) => d.wasted) * cost),
        /** Counted less than there should have been. */
        missing,
        missingValue: round2(missing * cost),
        closing: round2(left),
        leftValue: round2(left * cost),
        days: days.length,
      };
    })
    .filter((l) => !l.removed || l.days || l.closing);

  const theatreLines = theatres
    .map((t) => {
      const lines = itemLines.filter((l) => l.theatreId === t.id);
      const saved = new Set(inRange.filter((r) => r.theatreId === t.id && r.saved).map((r) => r.date));
      const sales = sum(lines, (l) => l.sales);
      // Only the days the canteen was filled, so a missed day doesn't make each person's spend look small.
      const audience = [...saved].reduce((n, day) => n + (audiences.get(`${t.id}|${day}`) ?? 0), 0);
      return {
        id: t.id,
        name: t.name,
        place: t.centre,
        region: t.region,
        removed: t.removed,
        items: lines.filter((l) => !l.removed).length,
        daysSaved: saved.size,
        bought: sum(
          purchases.filter((p) => p.theatreId === t.id),
          (p) => p.amount
        ),
        sales,
        audience,
        perHead: perHead(sales, audience),
        wastedValue: sum(lines, (l) => l.wastedValue),
        missingValue: sum(lines, (l) => l.missingValue),
        leftValue: sum(lines, (l) => l.leftValue),
      };
    })
    .filter((t) => !t.removed || t.items || t.bought || t.sales)
    .sort((a, b) => a.name.localeCompare(b.name));

  const nameOf = new Map(items.map((i) => [i.id, i]));
  const dayRows = (list: CanteenRow[]) =>
    list.map((r) => ({ ...r, name: nameOf.get(r.itemId)?.name ?? "Removed item", unit: nameOf.get(r.itemId)?.unit ?? "" }));

  const total = { sales: sum(theatreLines, (t) => t.sales), audience: sum(theatreLines, (t) => t.audience) };
  return {
    ask,
    today: ask.to,
    theatres: all.map((t) => ({ id: t.id, name: t.name, region: t.region, removed: t.removed })),
    rows: theatreLines,
    total: {
      bought: sum(theatreLines, (t) => t.bought),
      ...total,
      perHead: perHead(sum(theatreLines, (t) => (t.audience ? t.sales : 0)), total.audience),
      wastedValue: sum(theatreLines, (t) => t.wastedValue),
      missingValue: sum(theatreLines, (t) => t.missingValue),
      leftValue: sum(theatreLines, (t) => t.leftValue),
    },
    /** In the order of the canteen's sheet. */
    items: itemLines,
    /** Tickets sold each day, for one theatre. */
    audience: Object.fromEntries(ask.theatreId ? [...audiences].map(([key, n]) => [key.split("|")[1], n]) : []),
    /** What each show took for parking, for one theatre. */
    parking,
    /** Every item's day, newest day first. */
    days: dayRows(inRange)
      .map((r) => ({ ...r, theatre: theatres.find((t) => t.id === r.theatreId)?.name ?? "" }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.theatre.localeCompare(b.theatre) || a.name.localeCompare(b.name)),
    purchases: purchases.map((p) => ({ ...p, theatre: theatres.find((t) => t.id === p.theatreId)?.name ?? "" })),
  };
}
export type CanteenReport = Awaited<ReturnType<typeof canteenReport>>;
