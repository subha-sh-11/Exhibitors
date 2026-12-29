"use client";

import { useState } from "react";
import { dayLabel, rs, shortDay, shortRs } from "@/frontend/common/format";
import { CHART, card, td, tdRight, th, thRight } from "@/frontend/common/ui";

export type DayIncome = { day: string; ticketTotal: number; canteenTotal: number; parkingTotal: number; otherTotal: number; income: number };

const PARTS = [
  { key: "ticketTotal", label: "Tickets", color: CHART.tickets },
  { key: "canteenTotal", label: "Canteen", color: CHART.canteen },
  { key: "parkingTotal", label: "Parking", color: CHART.parking },
  { key: "otherTotal", label: "Other", color: CHART.other },
] as const;
const HEIGHT = 190;

/** Round steps up to just past the tallest day. */
function ticksFor(max: number) {
  if (max <= 0) return [0];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const top = Math.ceil(max / step);
  return Array.from({ length: top + 1 }, (_, i) => Math.round(i * step * 100) / 100);
}

/** What each day collected, split into tickets, canteen, parking and other. */
export default function IncomeChart({ days }: { days: DayIncome[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const ticks = ticksFor(Math.max(0, ...days.map((d) => d.income)));
  const top = ticks[ticks.length - 1] || 1;
  // Name as many days as fit without crowding.
  const every = Math.ceil(days.length / 10);
  const shown = open === null ? null : days[open];

  return (
    <section className={`${card} p-5`} aria-label="Collected by day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="border-l-4 border-brand-600 pl-2.5 text-sm font-semibold text-brand-700">Collected by day</h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-body">
          {PARTS.map((p) => (
            <span key={p.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
              {p.label}
            </span>
          ))}
          <button onClick={() => setAsTable((v) => !v)} className="font-medium text-brand-700 hover:underline">
            {asTable ? "Show chart" : "Show table"}
          </button>
        </div>
      </div>

      {asTable ? (
        <div className="mt-3 max-h-72 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Day</th>
                {PARTS.map((p) => (
                  <th key={p.key} className={thRight}>{p.label}</th>
                ))}
                <th className={thRight}>Collected</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className="border-b border-line last:border-0">
                  <td className={td}>{dayLabel(d.day)}</td>
                  {PARTS.map((p) => (
                    <td key={p.key} className={tdRight}>{rs(d[p.key])}</td>
                  ))}
                  <td className={`${tdRight} font-medium text-strong`}>{rs(d.income)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-5 flex gap-2">
          <div className="relative w-14 shrink-0" style={{ height: HEIGHT }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2 text-xs tabular-nums text-faint" style={{ top: HEIGHT - (t / top) * HEIGHT }}>
                {shortRs(t)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: HEIGHT }}>
              {ticks.map((t) => (
                <span key={t} className="absolute inset-x-0 border-t border-line" style={{ top: HEIGHT - (t / top) * HEIGHT }} />
              ))}
              <div className="absolute inset-0 flex">
                {days.map((d, i) => {
                  const parts = PARTS.filter((p) => d[p.key] > 0);
                  return (
                    <button
                      key={d.day}
                      aria-label={`${dayLabel(d.day)}: ${rs(d.income)}. ${PARTS.map((p) => `${p.label} ${rs(d[p.key])}`).join(", ")}`}
                      onMouseEnter={() => setOpen(i)}
                      onMouseLeave={() => setOpen(null)}
                      onFocus={() => setOpen(i)}
                      onBlur={() => setOpen(null)}
                      className={`flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end outline-none ${open === i ? "bg-chip/60" : ""}`}
                    >
                      {/* The last part drawn is on top, so it carries the rounded end. */}
                      <span className="flex w-3/5 max-w-[24px] flex-col-reverse gap-[2px]">
                        {parts.map((p, n) => (
                          <span
                            key={p.key}
                            className={n === parts.length - 1 ? "rounded-t" : ""}
                            style={{ background: p.color, height: Math.max(2, (d[p.key] / top) * HEIGHT - (n ? 2 : 0)) }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              {shown && open !== null && (
                <div
                  className="pointer-events-none absolute z-10 w-44 rounded-md border border-line bg-surface p-3 text-xs shadow-lg"
                  style={{
                    top: 0,
                    left: `${((open + 0.5) / days.length) * 100}%`,
                    transform: open > days.length / 2 ? "translateX(calc(-100% - 16px))" : "translateX(16px)",
                  }}
                >
                  <p className="font-medium text-strong">{dayLabel(shown.day)}</p>
                  {PARTS.map((p) => (
                    <p key={p.key} className="mt-1.5 flex items-center gap-1.5 text-body">
                      <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
                      {p.label}
                      <span className="ml-auto tabular-nums">{rs(shown[p.key])}</span>
                    </p>
                  ))}
                  <p className="mt-1.5 flex justify-between border-t border-line pt-1.5 font-semibold text-strong">
                    Collected <span className="tabular-nums">{rs(shown.income)}</span>
                  </p>
                </div>
              )}
            </div>
            <div className="mt-2 flex">
              {days.map((d, i) => (
                <span key={d.day} className="min-w-0 flex-1 text-center text-xs text-faint">
                  {/* Half as many fit on a phone. */}
                  {i % every === 0 && (
                    <span className={`-mx-6 whitespace-nowrap ${i % (every * 2) ? "hidden sm:inline" : ""}`}>{shortDay(d.day)}</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
