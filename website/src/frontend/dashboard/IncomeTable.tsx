"use client";

import Link from "next/link";
import type { SummaryRow } from "@/backend/shows/office";
import { count, rs } from "@/frontend/common/format";
import { CHART, card, td, tdRight, th, thRight } from "@/frontend/common/ui";

/** What each movie, theatre or day collected, with a bar to compare them. */
export default function IncomeTable({
  title,
  first,
  rows,
  empty,
  name = (r) => r.name,
  href,
}: {
  title: string;
  first: string;
  rows: SummaryRow[];
  empty: string;
  name?: (r: SummaryRow) => string;
  href?: (r: SummaryRow) => string;
}) {
  const most = Math.max(1, ...rows.map((r) => r.income));
  return (
    <section className={`${card} overflow-hidden`}>
      <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">{title}</h3>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-faint">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px]">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>{first}</th>
                <th className={thRight}>Shows</th>
                <th className={thRight}>Tickets</th>
                <th className={thRight}>Canteen</th>
                <th className={thRight}>Parking</th>
                <th className={thRight}>Other</th>
                <th className={thRight}>Collected</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <td className={td}>
                    {href ? (
                      <Link href={href(r)} className="font-medium text-strong hover:text-brand-700 hover:underline">{name(r)}</Link>
                    ) : (
                      <span className="font-medium text-strong">{name(r)}</span>
                    )}
                    <span className="mt-1.5 flex h-1.5 gap-[2px]" style={{ width: `${(r.income / most) * 100}%` }} aria-hidden>
                      {([["ticketTotal", CHART.tickets], ["canteenTotal", CHART.canteen], ["parkingTotal", CHART.parking], ["otherTotal", CHART.other]] as const)
                        .filter(([key]) => r[key] > 0)
                        .map(([key, color]) => (
                          <span key={key} className="min-w-[2px] rounded-full" style={{ flex: r[key], background: color }} />
                        ))}
                    </span>
                  </td>
                  <td className={tdRight}>{count(r.shows)}</td>
                  <td className={tdRight}>{rs(r.ticketTotal)}</td>
                  <td className={tdRight}>{rs(r.canteenTotal)}</td>
                  <td className={tdRight}>{rs(r.parkingTotal)}</td>
                  <td className={tdRight}>{rs(r.otherTotal)}</td>
                  <td className={`${tdRight} font-semibold text-strong`}>{rs(r.income)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
