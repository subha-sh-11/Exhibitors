"use client";

import { useRouter } from "next/navigation";
import { use, useState } from "react";
import type { CanteenReport } from "@/backend/canteen/report";
import { messageOf, useApi } from "@/frontend/common/api";
import { downloadFile } from "@/frontend/common/download";
import { count, indiaDay, rs } from "@/frontend/common/format";
import { card, field, Metric, Notice, PageHead, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { regionsIn, REGIONS, STATES, stateOf, type State } from "@/shared/regions";

type Asked = { from?: string; to?: string; state?: string; region?: string; theatreId?: string };

const showDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** A number of an item: whole, or with its decimals for kg and litres. */
const qty = (n: number) => (n ? n.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "–");

/** The first and last day of a month, `back` months before this one. */
function month(back: number): [string, string] {
  const [y, m] = indiaDay().split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 - back, 1));
  const last = new Date(Date.UTC(y, m - back, 0));
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return [day(first), back ? day(last) : indiaDay()];
}

/** Every theatre's canteen book: what was bought, sold, wasted and is left. Open a theatre for its items, day by day. */
export default function CanteenPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const asked = use(searchParams);
  const router = useRouter();
  const [thisFrom, today] = month(0);
  const from = asked.from || thisFrom;
  const to = asked.to || today;
  const filters = { state: asked.state ?? "", region: asked.region ?? "", theatreId: asked.theatreId ?? "" };
  const query = new URLSearchParams({ from, to, ...filters });
  for (const [k, v] of [...query]) if (!v) query.delete(k);
  const { data, error, loading } = useApi<CanteenReport>(`/api/canteen?${query}`);
  const [getting, setGetting] = useState(false);
  const [problem, setProblem] = useState("");

  /** Opens the page with some of its settings changed. Opening a theatre goes into the history, so Back returns. */
  function go(change: Partial<Asked>, push = false) {
    const next = new URLSearchParams({ from, to, ...filters, ...change } as Record<string, string>);
    for (const [k, v] of [...next]) if (!v) next.delete(k);
    (push ? router.push : router.replace)(`/admin/canteen?${next}`, { scroll: false });
  }

  async function download() {
    setGetting(true);
    setProblem("");
    try {
      await downloadFile(`/api/canteen/excel?${query}`, `Canteen ${from} to ${to}.xlsx`);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setGetting(false);
    }
  }

  const state = filters.state as State | "";
  const regions = state ? regionsIn(state) : [...REGIONS];
  const theatres = (data?.theatres ?? []).filter((t) => (!state || stateOf(t.region) === state) && (!filters.region || t.region === filters.region));
  const one = filters.theatreId ? data?.rows.find((r) => r.id === filters.theatreId) : null;
  const presets: [string, [string, string]][] = [
    ["Today", [today, today]],
    ["Last 7 days", [indiaDay(-6), today]],
    ["This month", month(0)],
    ["Last month", month(1)],
  ];
  const t = data?.total;

  return (
    <div className="space-y-5">
      <PageHead
        title={one ? `Canteen · ${one.name}` : "Canteen"}
        actions={
          <button onClick={download} disabled={getting || !data} className={secondary}>
            {getting ? "Making it…" : "Download Excel"}
          </button>
        }
      >
        Each theatre&apos;s canteen stock, as its manager fills it on the phone: what was there in the morning, bought, sold, wasted and left. It&apos;s kept
        apart from the shows and the cash book. Open a theatre to see its items day by day.
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && go({ from: e.target.value })} className={`${field} !w-auto`} />
        <span className="text-sm text-faint">to</span>
        <input aria-label="To" type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && go({ to: e.target.value })} className={`${field} !w-auto`} />
        <div className="flex flex-wrap gap-1">
          {presets.map(([label, [f, l]]) => (
            <button
              key={label}
              onClick={() => go({ from: f, to: l })}
              aria-pressed={from === f && to === l}
              className={`rounded-md px-2.5 py-1.5 text-sm font-medium ${from === f && to === l ? "bg-chip text-strong" : "text-body hover:bg-chip"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="State" value={filters.state} onChange={(e) => go({ state: e.target.value, region: "", theatreId: "" })} className={`${field} !w-auto`}>
          <option value="">Both states</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Region" value={filters.region} onChange={(e) => go({ region: e.target.value, theatreId: "" })} className={`${field} !w-auto`}>
          <option value="">All regions</option>
          {regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select aria-label="Theatre" value={filters.theatreId} onChange={(e) => go({ theatreId: e.target.value }, true)} className={`${field} !w-auto max-w-64`}>
          <option value="">All theatres</option>
          {theatres.map((x) => <option key={x.id} value={x.id}>{x.name}{x.removed ? " (deleted)" : ""}</option>)}
        </select>
        {(filters.state || filters.region || filters.theatreId) && (
          <button onClick={() => go({ state: "", region: "", theatreId: "" })} className="text-sm font-medium text-brand-700 hover:underline">
            Clear
          </button>
        )}
      </div>

      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}

      {t && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Bought" value={rs(t.bought)} hint={`${showDay(from)} to ${showDay(to)}`} />
          <Metric label="Sales" value={rs(t.sales)} hint="Sold × each item's price" />
          <Metric label="Wastage" value={rs(t.wastedValue)} hint="At what it cost" />
          <Metric label="Missing" value={rs(t.missingValue)} hint="Counted less than there should be" />
          <Metric label="Stock left" value={rs(t.leftValue)} hint={`At the end of ${showDay(to)}`} />
        </div>
      )}

      {filters.theatreId ? <OneTheatre data={data} loading={loading} /> : <ByTheatre data={data} loading={loading || (!data && !error)} onOpen={(id) => go({ theatreId: id }, true)} />}

      <p className="max-w-3xl text-xs text-faint">
        Each day opens with the day before&apos;s closing, unless the manager typed another opening. What should be left is the opening and what was bought, less
        what was sold and wasted. When the manager counts something else, the count is the closing and the difference shows as missing or extra. Wastage,
        missing stock and stock left are valued at what each item cost: all that was paid for it, over how many were bought.
      </p>
    </div>
  );
}

function ByTheatre({ data, loading, onOpen }: { data: CanteenReport | null; loading: boolean; onOpen: (id: string) => void }) {
  const t = data?.total;
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full min-w-[900px]">
        <thead>
          <tr className="border-b border-line">
            <th className={`${th} min-w-48`}>Theatre</th>
            <th className={thRight}>Items</th>
            <th className={thRight}>Days saved</th>
            <th className={thRight}>Bought</th>
            <th className={thRight}>Sales</th>
            <th className={thRight}>Wastage</th>
            <th className={thRight}>Missing</th>
            <th className={thRight}>Stock left</th>
          </tr>
        </thead>
        <tbody>
          {!data?.rows.length && (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-sm text-faint">
                {loading ? "Loading…" : "No theatres here. Clear a filter."}
              </td>
            </tr>
          )}
          {data?.rows.map((r) => (
            <tr key={r.id} className="relative border-b border-line last:border-0 hover:bg-muted">
              <td className={td}>
                <button onClick={() => onOpen(r.id)} className="text-left font-medium text-strong after:absolute after:inset-0 hover:text-brand-700 hover:underline">
                  {r.name}
                  {r.removed ? " (deleted)" : ""}
                  <span className="sr-only">, see its items day by day</span>
                </button>
                <div className="text-xs text-faint">{[r.place, r.region].filter(Boolean).join(" · ")}</div>
                {!r.items && <div className="text-xs text-amber-700 dark:text-amber-300">No items yet</div>}
              </td>
              <td className={tdRight}>{count(r.items)}</td>
              <td className={tdRight}>{count(r.daysSaved)}</td>
              <td className={tdRight}>{rs(r.bought)}</td>
              <td className={tdRight}>{rs(r.sales)}</td>
              <td className={tdRight}>{rs(r.wastedValue)}</td>
              <td className={`${tdRight} ${r.missingValue ? "text-rose-600" : ""}`}>{rs(r.missingValue)}</td>
              <td className={`${tdRight} font-medium text-strong`}>{rs(r.leftValue)}</td>
            </tr>
          ))}
        </tbody>
        {t && data.rows.length > 1 && (
          <tfoot>
            <tr className="border-t border-line bg-muted">
              <td className={`${td} font-semibold text-strong`} colSpan={3}>
                Total
              </td>
              <td className={tdRight}>{rs(t.bought)}</td>
              <td className={tdRight}>{rs(t.sales)}</td>
              <td className={tdRight}>{rs(t.wastedValue)}</td>
              <td className={tdRight}>{rs(t.missingValue)}</td>
              <td className={`${tdRight} font-semibold text-strong`}>{rs(t.leftValue)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function OneTheatre({ data, loading }: { data: CanteenReport | null; loading: boolean }) {
  if (!data) return <div className={`${card} px-4 py-8 text-center text-sm text-faint`}>{loading ? "Loading…" : ""}</div>;
  const dates = [...new Set([...data.days.map((d) => d.date), ...data.purchases.map((p) => p.date)])].sort().reverse();
  return (
    <>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-strong">By item</h2>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-line">
                <th className={`${th} min-w-44`}>Item</th>
                <th className={thRight}>Opening</th>
                <th className={thRight}>Bought</th>
                <th className={thRight}>Sold</th>
                <th className={thRight}>Wasted</th>
                <th className={thRight}>Missing</th>
                <th className={thRight}>Closing</th>
                <th className={thRight}>Bought ₹</th>
                <th className={thRight}>Sales ₹</th>
              </tr>
            </thead>
            <tbody>
              {!data.items.length && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-faint">
                    No canteen items yet. The manager adds them on the phone, under the theatre&apos;s Canteen.
                  </td>
                </tr>
              )}
              {data.items.map((i) => (
                <tr key={i.itemId} className="border-b border-line last:border-0">
                  <td className={td}>
                    <span className="font-medium text-strong">{i.name}</span>
                    {i.removed && <span className="text-faint"> (removed)</span>}
                    <div className="text-xs text-faint">
                      {i.unit}
                      {i.price ? ` · sells at ${rs(i.price)}` : ""}
                      {i.cost ? ` · cost ${rs(i.cost)}` : ""}
                    </div>
                  </td>
                  <td className={tdRight}>{qty(i.opening)}</td>
                  <td className={tdRight}>{qty(i.bought)}</td>
                  <td className={tdRight}>{qty(i.sold)}</td>
                  <td className={tdRight}>{qty(i.wasted)}</td>
                  <td className={`${tdRight} ${i.missing ? "text-rose-600" : ""}`}>{qty(i.missing)}</td>
                  <td className={`${tdRight} font-medium text-strong`}>{qty(i.closing)}</td>
                  <td className={tdRight}>{rs(i.boughtAmount)}</td>
                  <td className={tdRight}>{rs(i.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-strong">Day by day</h2>
        {!dates.length && <div className={`${card} px-4 py-8 text-center text-sm text-faint`}>Nothing was saved or bought on these days.</div>}
        {dates.map((date) => {
          const rows = data.days.filter((d) => d.date === date);
          const bought = data.purchases.filter((p) => p.date === date);
          const notSaved = rows.length > 0 && rows.every((r) => !r.saved);
          return (
            <div key={date} className={`${card} overflow-x-auto`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="font-medium text-strong">{showDay(date)}</span>
                <span className="text-xs text-faint">
                  {notSaved ? "Stock not saved yet · " : ""}
                  Bought {rs(bought.reduce((n, p) => n + p.amount, 0))} · Sales {rs(rows.reduce((n, r) => n + r.sales, 0))}
                </span>
              </div>
              {rows.length > 0 && (
                <table className="w-full min-w-[860px]">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={`${th} min-w-44`}>Item</th>
                      <th className={thRight}>Opening</th>
                      <th className={thRight}>Bought</th>
                      <th className={thRight}>Sold</th>
                      <th className={thRight}>Wasted</th>
                      <th className={thRight}>Should be left</th>
                      <th className={thRight}>Closing</th>
                      <th className={thRight}>Sales ₹</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.itemId} className="border-b border-line last:border-0">
                        <td className={td}>
                          <span className="text-strong">{r.name}</span> <span className="text-xs text-faint">{r.unit}</span>
                        </td>
                        <td className={tdRight}>{qty(r.opening)}</td>
                        <td className={tdRight}>{qty(r.bought)}</td>
                        <td className={tdRight}>{qty(r.sold)}</td>
                        <td className={tdRight}>{qty(r.wasted)}</td>
                        <td className={tdRight}>{qty(r.expected)}</td>
                        <td className={`${tdRight} font-medium text-strong`}>
                          {qty(r.closing)}
                          {r.difference !== 0 && (
                            <div className={`text-xs ${r.difference < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                              {r.difference < 0 ? `${qty(-r.difference)} missing` : `${qty(r.difference)} extra`}
                            </div>
                          )}
                        </td>
                        <td className={tdRight}>{rs(r.sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {bought.length > 0 && (
                <div className="border-t border-line px-4 py-2.5">
                  <div className="mb-1 text-xs font-medium text-faint">Purchases</div>
                  <ul className="space-y-1 text-sm">
                    {bought.map((p) => (
                      <li key={p.id} className="flex flex-wrap justify-between gap-x-4">
                        <span className="text-body">
                          <span className="font-medium text-strong">{p.item}</span> · {qty(p.qty)} {p.unit}
                          {p.note && <span className="text-faint"> · {p.note}</span>}
                          <span className="text-faint"> · by {p.enteredBy}</span>
                        </span>
                        <span className="tabular-nums text-strong">{rs(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
