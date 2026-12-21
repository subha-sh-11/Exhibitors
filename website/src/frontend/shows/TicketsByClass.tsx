import type { OfficeShow } from "@/backend/shows/office";
import { count, rs } from "@/frontend/common/format";
import { card, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { lineAmount, type TicketLine } from "@/shared/lines";
import { round2 } from "@/shared/money";

type Row = { name: string; sold: number; amount: number; low: number; high: number };

/** Each seat class's total over the shows, and the range of prices it was charged at. */
function byClass(lines: TicketLine[]): Row[] {
  const all = new Map<string, Row>();
  for (const l of lines) {
    if (l.price === null || !l.qty) continue;
    const key = l.item.toLowerCase();
    const row = all.get(key) ?? { name: l.item, sold: 0, amount: 0, low: l.price, high: l.price };
    row.sold += l.qty;
    row.amount += lineAmount(l.price, l.qty);
    row.low = Math.min(row.low, l.price);
    row.high = Math.max(row.high, l.price);
    all.set(key, row);
  }
  return [...all.values()].sort((a, b) => b.amount - a.amount);
}

/** The shows' tickets, added up by seat class. */
export default function TicketsByClass({ shows }: { shows: OfficeShow[] }) {
  const rows = byClass(shows.flatMap((s) => s.tickets));
  if (!rows.length) return <p className={`${card} px-4 py-8 text-center text-sm text-faint`}>No tickets sold in these shows.</p>;
  return (
    <section className={`${card} max-w-3xl overflow-x-auto`}>
      <table className="w-full">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>Seat class</th>
            <th className={thRight}>Tickets sold</th>
            <th className={thRight}>Price charged</th>
            <th className={thRight}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-line last:border-0">
              <td className={`${td} font-medium text-strong`}>{r.name}</td>
              <td className={tdRight}>{count(r.sold)}</td>
              <td className={tdRight}>{r.low === r.high ? rs(r.low) : `${rs(r.low)} to ${rs(r.high)}`}</td>
              <td className={`${tdRight} font-medium text-strong`}>{rs(round2(r.amount))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
