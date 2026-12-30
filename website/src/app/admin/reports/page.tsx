"use client";

import { useRouter } from "next/navigation";
import { use, useState } from "react";
import type { Report, ReportRow } from "@/backend/reports/sums";
import { messageOf, useApi } from "@/frontend/common/api";
import { downloadFile } from "@/frontend/common/download";
import { count, indiaDay, rs } from "@/frontend/common/format";
import { card, CHART, field, Metric, Notice, PageHead, secondary, Segmented, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { regionsIn, REGIONS, STATES, stateOf, type State } from "@/shared/regions";
import { filledText } from "@/shared/seats";
import { isView, ONLINE_IN, OPENS_TO, VIEW_TITLE, VIEWS, type View } from "@/shared/reports";

type Asked = { by?: string; from?: string; to?: string; state?: string; region?: string; theatreId?: string; movieId?: string };
type Filter = "state" | "region" | "theatreId" | "movieId";

/** What opening a row filters on. */
const FILTER_OF: Record<View, Filter> = { state: "state", region: "region", theatre: "theatreId", movie: "movieId" };

const showDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The first and last day of a month, `back` months before this one. */
function month(back: number): [string, string] {
  const [y, m] = indiaDay().split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 - back, 1));
  const last = new Date(Date.UTC(y, m - back, 0));
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return [day(first), back ? day(last) : indiaDay()];
}

/** Every show between two dates, added up by state, region, theatre or movie. Opening a row shows what's inside it. */
export default function ReportsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const asked = use(searchParams);
  const router = useRouter();
  const view: View = isView(asked.by) ? asked.by : "state";
  const [thisFrom, today] = month(0);
  const from = asked.from || thisFrom;
  const to = asked.to || today;
  const filters = { state: asked.state ?? "", region: asked.region ?? "", theatreId: asked.theatreId ?? "", movieId: asked.movieId ?? "" };
  const query = new URLSearchParams({ by: view, from, to, ...filters });
  for (const [k, v] of [...query]) if (!v) query.delete(k);
  const { data, error, loading } = useApi<Report>(`/api/reports?${query}`);
  const [getting, setGetting] = useState(false);
  const [problem, setProblem] = useState("");

  /** Opens the page with some of its settings changed. A new view goes into the history, so Back returns to it. */
  function go(change: Partial<Asked>, push = false) {
    const next = new URLSearchParams({ by: view, from, to, ...filters, ...change } as Record<string, string>);
    for (const [k, v] of [...next]) if (!v) next.delete(k);
    (push ? router.push : router.replace)(`/admin/reports?${next}`, { scroll: false });
  }

  function open(r: ReportRow) {
    if (!r.key) return;
    go({ by: OPENS_TO[view], [FILTER_OF[view]]: r.key }, true);
  }

  async function download() {
    setGetting(true);
    setProblem("");
    try {
      await downloadFile(`/api/reports/excel?${query}`, `Report ${from} to ${to}.xlsx`);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setGetting(false);
    }
  }

  const state = filters.state as State | "";
  const regions = state ? regionsIn(state) : [...REGIONS];
  const theatres = (data?.theatres ?? []).filter((t) => (!state || stateOf(t.region) === state) && (!filters.region || t.region === filters.region));
  const theatreName = data?.theatres.find((t) => t.id === filters.theatreId)?.name;
  const movieName = data?.movies.find((m) => m.id === filters.movieId)?.name;
  const chips: [Filter, string][] = (
    [
      ["state", filters.state],
      ["region", filters.region],
      ["theatreId", filters.theatreId && (theatreName ?? "A theatre")],
      ["movieId", filters.movieId && (movieName ?? "A movie")],
    ] as [Filter, string][]
  ).filter(([, label]) => label);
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
        title="Reports"
        actions={
          <button onClick={download} disabled={getting || !data} className={secondary}>
            {getting ? "Making it…" : "Download Excel"}
          </button>
        }
      >
        What the shows collected between two dates, by state, region, theatre or movie. Open a row to see what&apos;s inside it. The Excel file has a sheet for
        each.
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
        <Segmented value={view} options={VIEWS.map((v) => [v, `By ${VIEW_TITLE[v].toLowerCase()}`])} onChange={(by) => go({ by }, true)} />
        <select aria-label="State" value={filters.state} onChange={(e) => go({ state: e.target.value, region: "", theatreId: "" })} className={`${field} !w-auto`}>
          <option value="">Both states</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Region" value={filters.region} onChange={(e) => go({ region: e.target.value, theatreId: "" })} className={`${field} !w-auto`}>
          <option value="">All regions</option>
          {regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select aria-label="Theatre" value={filters.theatreId} onChange={(e) => go({ theatreId: e.target.value })} className={`${field} !w-auto max-w-56`}>
          <option value="">All theatres</option>
          {theatres.map((x) => <option key={x.id} value={x.id}>{x.name}{x.removed ? " (deleted)" : ""}</option>)}
        </select>
        <select aria-label="Movie" value={filters.movieId} onChange={(e) => go({ movieId: e.target.value })} className={`${field} !w-auto max-w-56`}>
          <option value="">All movies</option>
          {(data?.movies ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-faint">Only:</span>
          {chips.map(([key, label]) => (
            <button
              key={key}
              onClick={() => go(key === "state" ? { state: "", region: "", theatreId: "" } : { [key]: "" })}
              aria-label={`Show more than ${label}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-chip px-3 py-1 font-medium text-strong hover:bg-muted"
            >
              {label} <span aria-hidden className="text-faint">×</span>
            </button>
          ))}
          <button onClick={() => go({ state: "", region: "", theatreId: "", movieId: "" })} className="font-medium text-brand-700 hover:underline">Clear all</button>
        </div>
      )}

      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {t && t.waiting > 0 && (
        <Notice tone="warn">
          {count(t.waiting)} {t.waiting === 1 ? "show isn't" : "shows aren't"} approved yet. They&apos;re counted, so these figures can still change.
        </Notice>
      )}

      {t && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric main label="Collected" value={rs(t.collected)} hint={`${showDay(from)} to ${showDay(to)}`} />
          <Metric label="Tickets sold" value={count(t.sold)} hint={`${count(t.shows)} shows${t.seats ? `, ${filledText(t)} of seats` : ""}`} />
          <Metric label="Ticket gross" value={rs(t.gross)} swatch={CHART.tickets} hint={`Nett ${rs(t.nett)}`} />
          <Metric label="All GST" value={rs(t.gst)} hint="Tickets, canteen and parking" />
          <Metric label="Cash" value={rs(t.cash)} hint={`${rs(t.online)} paid online`} />
        </div>
      )}

      {t && t.online > 0 && (
        <section className={`${card} flex flex-wrap items-baseline gap-x-8 gap-y-2 px-4 py-3 text-sm`}>
          <h2 className="font-semibold text-strong">Paid online {rs(t.online)}</h2>
          {ONLINE_IN.map(([title, key]) => (
            <span key={key} className="text-faint">
              {title} <b className="tabular-nums text-strong">{rs(t[key])}</b>
            </span>
          ))}
        </section>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[1060px]">
          <thead>
            <tr className="border-b border-line">
              <th className={`${th} min-w-48`}>{VIEW_TITLE[view]}</th>
              <th className={thRight}>Shows</th>
              <th className={thRight}>Tickets sold</th>
              <th className={thRight}>Seats filled</th>
              <th className={thRight}>Ticket gross</th>
              <th className={thRight}>Canteen</th>
              <th className={thRight}>Parking</th>
              <th className={thRight}>Other</th>
              <th className={thRight}>Collected</th>
              <th className={thRight}>All GST</th>
              <th className={thRight}>Paid online</th>
            </tr>
          </thead>
          <tbody>
            {!data?.rows.length && (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-sm text-faint">
                  {loading || !data ? (error ? "" : "Loading…") : "No shows on these days. Choose other dates or clear a filter."}
                </td>
              </tr>
            )}
            {data?.rows.map((r) => (
              <Row key={r.key || "none"} r={r} most={Math.max(1, ...data.rows.map((x) => x.collected))} opens={r.key ? VIEW_TITLE[OPENS_TO[view]] : null} onOpen={() => open(r)} />
            ))}
          </tbody>
          {t && data.rows.length > 1 && (
            <tfoot>
              <tr className="border-t border-line bg-muted font-semibold text-strong">
                <td className={`${td} font-semibold text-strong`}>Total</td>
                <td className={tdRight}>{count(t.shows)}</td>
                <td className={tdRight}>{count(t.sold)}</td>
                <td className={tdRight}>{filledText(t)}</td>
                <td className={tdRight}>{rs(t.gross)}</td>
                <td className={tdRight}>{rs(t.canteen)}</td>
                <td className={tdRight}>{rs(t.parking)}</td>
                <td className={tdRight}>{rs(t.other)}</td>
                <td className={`${tdRight} font-semibold text-strong`}>{rs(t.collected)}</td>
                <td className={tdRight}>{rs(t.gst)}</td>
                <td className={tdRight}>{rs(t.online)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="max-w-3xl text-xs text-faint">
        Every show entered counts, approved or not. Amounts include their GST, as the managers entered them. Ticket nett is the gross less its GST and the
        maintenance charge. Seats filled counts only screens whose seats are set in Theatres. Kurnool and Eluru are counted in Andhra Pradesh.
      </p>
    </div>
  );
}

function Row({ r, most, opens, onOpen }: { r: ReportRow; most: number; opens: string | null; onOpen: () => void }) {
  const parts = [
    [r.gross, CHART.tickets],
    [r.canteen, CHART.canteen],
    [r.parking, CHART.parking],
    [r.other, CHART.other],
  ] as const;
  return (
    <tr className="relative border-b border-line last:border-0 hover:bg-muted">
      <td className={td}>
        {opens ? (
          <button onClick={onOpen} className="text-left font-medium text-strong after:absolute after:inset-0 hover:text-brand-700 hover:underline">
            {r.name}
            <span className="sr-only">, see by {opens.toLowerCase()}</span>
          </button>
        ) : (
          <span className="font-medium text-strong">{r.name}</span>
        )}
        <div className="text-xs text-faint">{r.detail}</div>
        {r.waiting > 0 && <div className="text-xs text-amber-700 dark:text-amber-300">{count(r.waiting)} not approved yet</div>}
        <span className="mt-1.5 flex h-1.5 gap-[2px]" style={{ width: `${(r.collected / most) * 100}%` }} aria-hidden>
          {parts
            .filter(([n]) => n > 0)
            .map(([n, color]) => (
              <span key={color} className="min-w-[2px] rounded-full" style={{ flex: n, background: color }} />
            ))}
        </span>
      </td>
      <td className={tdRight}>{count(r.shows)}</td>
      <td className={tdRight}>{count(r.sold)}</td>
      <td className={tdRight}>{filledText(r)}</td>
      <td className={tdRight}>{rs(r.gross)}</td>
      <td className={tdRight}>{rs(r.canteen)}</td>
      <td className={tdRight}>{rs(r.parking)}</td>
      <td className={tdRight}>{rs(r.other)}</td>
      <td className={`${tdRight} font-semibold text-strong`}>{rs(r.collected)}</td>
      <td className={tdRight}>{rs(r.gst)}</td>
      <td className={tdRight}>{rs(r.online)}</td>
    </tr>
  );
}
