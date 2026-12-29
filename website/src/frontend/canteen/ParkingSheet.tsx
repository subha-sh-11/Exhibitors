import type { CanteenReport } from "@/backend/canteen/report";
import { count, rs } from "@/frontend/common/format";
import { td, tdRight, th, thRight } from "@/frontend/common/ui";
import { VEHICLES } from "@/shared/lines";
import { round2 } from "@/shared/money";

const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const pinned = "sticky left-0 z-10";

/** Parking as the company's own sheet has it: each day's vehicles, and what each show took. */
export default function ParkingSheet({ data }: { data: CanteenReport }) {
  const { parking } = data;
  const dates = [...new Set(parking.map((p) => p.date))].sort();
  const shows = [...new Set([...parking].sort((a, b) => a.time.localeCompare(b.time)).map((p) => p.label))];
  if (!dates.length) return <div className="px-4 py-8 text-center text-sm text-faint">No parking was entered on these days.</div>;
  const line = (on: typeof parking, audience: number) => {
    const total = round2(on.reduce((n, p) => n + p.amount, 0));
    return {
      total: rs(total),
      audience: audience ? count(audience) : "–",
      head: audience ? rs(round2(total / audience)) : "–",
      vehicles: VEHICLES.map((v) => count(on.reduce((n, p) => n + p[v.key], 0))),
      shows: shows.map((s) => rs(on.filter((p) => p.label === s).reduce((n, p) => n + p.amount, 0))),
    };
  };
  const all = line(parking, dates.reduce((n, d) => n + (data.audience[d] ?? 0), 0));
  const foot = `${tdRight} border-t border-line bg-muted font-medium !text-strong`;
  return (
    <table className="w-full border-separate border-spacing-0">
      <thead className="sticky top-0 z-20">
        <tr>
          <th className={`${th} ${pinned} border-b border-line`}>Date</th>
          {["Total", "Audience", "Per head", ...VEHICLES.map((v) => v.title), ...shows].map((h, i) => (
            <th key={i} className={`${thRight} whitespace-nowrap border-b border-line ${i === 3 || i === 3 + VEHICLES.length ? "border-l" : ""}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {dates.map((d) => {
          const r = line(parking.filter((p) => p.date === d), data.audience[d] ?? 0);
          return (
            <tr key={d} className="group">
              <td className={`${td} ${pinned} whitespace-nowrap border-b border-line bg-surface font-medium text-strong group-hover:bg-muted`}>{dayName(d)}</td>
              {[r.total, r.audience, r.head, ...r.vehicles, ...r.shows].map((v, i) => (
                <td key={i} className={`${tdRight} border-b border-line group-hover:bg-muted ${i ? "" : "font-semibold !text-strong"} ${i === 3 || i === 3 + VEHICLES.length ? "border-l" : ""}`}>{v}</td>
              ))}
            </tr>
          );
        })}
      </tbody>
      <tfoot className="sticky bottom-0 z-20">
        <tr>
          <td className={`${td} ${pinned} border-t border-line bg-muted font-semibold !text-strong`}>Total</td>
          {[all.total, all.audience, all.head, ...all.vehicles, ...all.shows].map((v, i) => <td key={i} className={foot}>{v}</td>)}
        </tr>
      </tfoot>
    </table>
  );
}
