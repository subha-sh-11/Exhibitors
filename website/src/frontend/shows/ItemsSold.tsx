import type { OfficeShow } from "@/backend/shows/office";
import { count, rs } from "@/frontend/common/format";
import { card, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { lineAmount } from "@/shared/lines";

type Priced = { name: string; price: number | null; sold: number | null };
type ByName = { name: string; sold: number; amount: number; low: number; high: number };

/** Each item's total over the shows, and the range of prices it was charged at. */
function byName(lines: Priced[]): ByName[] {
  const all = new Map<string, ByName>();
  for (const l of lines) {
    if (l.price === null || !l.sold) continue;
    const key = l.name.toLowerCase();
    const row = all.get(key) ?? { name: l.name, sold: 0, amount: 0, low: l.price, high: l.price };
    row.sold += l.sold;
    row.amount += lineAmount(l.price, l.sold);
    row.low = Math.min(row.low, l.price);
    row.high = Math.max(row.high, l.price);
    all.set(key, row);
  }
  return [...all.values()].sort((a, b) => b.amount - a.amount);
}

/** What the shows sold, added up by seat class, snack, vehicle and other income. */
export default function ItemsSold({ shows }: { shows: OfficeShow[] }) {
  const boxes = [
    { title: "Tickets by class", sold: "Sold", rows: byName(shows.flatMap((s) => s.tickets.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
    { title: "Canteen by item", sold: "Sold", rows: byName(shows.flatMap((s) => s.canteen.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
    { title: "Parking by vehicle", sold: "Vehicles", rows: byName(shows.flatMap((s) => s.parking.map((l) => ({ name: l.type, price: l.rate, sold: l.vehicles })))) },
    { title: "Other income by item", sold: "Number", rows: byName(shows.flatMap((s) => s.other.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
  ].filter((b) => b.rows.length);
  if (!boxes.length) return <p className={`${card} px-4 py-8 text-center text-sm text-faint`}>Nothing sold in these shows.</p>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {boxes.map((box) => (
        <section key={box.title} className={`${card} overflow-hidden`}>
          <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">{box.title}</h3>
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Name</th>
                <th className={thRight}>{box.sold}</th>
                <th className={thRight}>Price charged</th>
                <th className={thRight}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {box.rows.map((r) => (
                <tr key={r.name} className="border-b border-line last:border-0">
                  <td className={`${td} font-medium text-strong`}>{r.name}</td>
                  <td className={tdRight}>{count(r.sold)}</td>
                  <td className={tdRight}>{r.low === r.high ? rs(r.low) : `${rs(r.low)} to ${rs(r.high)}`}</td>
                  <td className={`${tdRight} font-medium text-strong`}>{rs(Math.round(r.amount * 100) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
