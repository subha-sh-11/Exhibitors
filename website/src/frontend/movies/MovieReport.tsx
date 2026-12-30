"use client";

import { Fragment, useMemo, useState } from "react";
import type { MovieReport as Report, ReportRow } from "@/backend/shows/report";
import { useApi } from "@/frontend/common/api";
import { count, dayLabel, rs } from "@/frontend/common/format";
import { card, Notice, openLink, openRow } from "@/frontend/common/ui";
import { filledText, type SeatSums } from "@/shared/seats";
import { ALL_THEATRES, districtsOf, matchesTheatre, TheatreFilterBar } from "@/frontend/theatres/TheatreFilters";
import TheatreDayDrawer from "./TheatreDayDrawer";

const DAY = ["shows", "gross", "gst", "nett", "audience", "canteen", "parking", "other", "collected"] as const;
const RUN = ["runGross", "runAudience", "runCollected"] as const;
type Key = (typeof DAY)[number] | (typeof RUN)[number];
type Sums = Record<Key, number> & SeatSums;
const MONEY = new Set<Key>(["gross", "gst", "nett", "canteen", "parking", "other", "collected", "runGross", "runCollected"]);

const sumOf = (rows: ReportRow[]): Sums =>
  Object.fromEntries([...DAY, ...RUN, "seats" as const, "seated" as const].map((k) => [k, Math.round(rows.reduce((n, r) => n + r[k], 0) * 100) / 100])) as Sums;
/** A dash for nothing, so the figures that are there stand out. */
const shown = (k: Key, n: number) => (!n ? "—" : MONEY.has(k) ? rs(n) : count(n));

/** How full the day's shows were, under the audience. */
const Filled = ({ of }: { of: SeatSums }) => (of.seats > 0 ? <span className="block text-xs font-normal text-faint">{filledText(of)} full</span> : null);

const num = "px-3 py-2.5 text-right text-sm tabular-nums whitespace-nowrap";
const head = "px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-faint whitespace-nowrap";
const run = "bg-amber-50/70 dark:bg-amber-500/[0.06]";

/** "Day 3 · Sat, 19 Dec 2026", or just the date when the movie has no release date. */
const nameOf = (d: { date: string; name: string | null }) => [d.name, dayLabel(d.date)].filter(Boolean).join(" · ");

/** One day of the movie at every theatre it plays at, and each theatre's run so far. A row opens that theatre's shows for the day. */
export default function MovieReport({ movieId, date, onDate }: { movieId: string; date: string | null; onDate: (date: string) => void }) {
  const { data, error, load } = useApi<Report>(`/api/movies/${encodeURIComponent(movieId)}/report${date ? `?date=${date}` : ""}`, 30_000);
  const [filter, setFilter] = useState(ALL_THEATRES);
  const [opened, setOpened] = useState<string | null>(null);
  const districts = useMemo(() => districtsOf(data?.theatres ?? [], filter.region), [data, filter.region]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-faint">Loading…</p>;

  const rows = data.theatres.filter((t) => matchesTheatre(t, filter));
  const groups = (
    [
      ["Multiplex", rows.filter((t) => t.type === "multiplex")],
      ["Single screen", rows.filter((t) => t.type === "single")],
    ] as const
  ).filter(([, list]) => list.length);
  const day = data.days.find((d) => d.date === data.date) ?? { date: data.date, name: null };
  const dayTitle = day.name ?? dayLabel(data.date);
  const lead = 2;
  const total = sumOf(rows);
  const everyRow = rows.length === data.theatres.length;

  const cells = (s: Sums, strong = false) => (
    <>
      {DAY.map((k) => (
        <td key={k} className={`${num} ${strong ? "font-semibold text-strong" : "text-body"}`}>
          {shown(k, s[k])}
          {k === "audience" && <Filled of={s} />}
        </td>
      ))}
      {RUN.map((k) => (
        <td key={k} className={`${num} ${run} ${strong ? "font-semibold text-strong" : "text-body"}`}>{shown(k, s[k])}</td>
      ))}
    </>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-strong">Daily report</h3>
          <p className="mt-0.5 text-sm text-faint">{nameOf(day)}</p>
        </div>
        <DayPicker days={data.days} date={data.date} onChange={onDate} />
      </div>

      <TheatreFilterBar filter={filter} onChange={setFilter} districts={districts} shown={rows.length} />

      <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-faint">
        {(
          [
            ["gross", "gross"],
            ["gst", "GST"],
            ["nett", "nett"],
            ["audience", "audience"],
            ["collected", "collected"],
            ["runCollected", "collected in the run"],
          ] as [Key, string][]
        ).map(([k, label]) => (
          <span key={k}>
            <b className="font-semibold tabular-nums text-strong">{MONEY.has(k) ? rs(total[k]) : count(total[k])}</b> {label}
          </span>
        ))}
      </p>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[1180px]">
          <thead>
            <tr className="border-b border-line">
              <th colSpan={lead} />
              <th colSpan={DAY.length} className="px-3 pt-3 text-center text-sm font-semibold text-strong">{dayTitle}</th>
              <th colSpan={RUN.length} className={`px-3 pt-3 text-center text-sm font-semibold text-strong ${run}`}>Run total to {dayTitle}</th>
            </tr>
            <tr className="border-b border-line">
              <th className={`${head} w-12`}>No.</th>
              <th className={`${head} text-left`}>Theatre</th>
              {["Shows", "Gross", "GST", "Nett", "Audience", "Canteen", "Parking", "Other", "Collected"].map((h) => (
                <th key={h} className={head}>{h}</th>
              ))}
              {["Gross", "Audience", "Collected"].map((h) => (
                <th key={h} className={`${head} ${run}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!rows.length && (
              <tr>
                <td colSpan={lead + DAY.length + RUN.length} className="px-4 py-8 text-center text-sm text-faint">
                  {data.theatres.length ? "No theatres match." : "No theatres yet."}
                </td>
              </tr>
            )}
            {groups.map(([label, list]) => (
              <Fragment key={label}>
                <tr className="border-b border-line bg-brand-50/60 dark:bg-brand-500/[0.08]">
                  <td colSpan={lead + DAY.length + RUN.length} className="px-3 py-2 text-sm font-semibold text-brand-700 dark:text-brand-300">{label}</td>
                </tr>
                {list.map((t) => (
                  <tr key={t.id} className={openRow}>
                    <td className={`${num} text-faint`}>{t.no ?? ""}</td>
                    <td className="px-3 py-2.5 text-sm">
                      <button type="button" onClick={() => setOpened(t.id)} className={`${openLink} text-left`}>
                        {t.name}
                      </button>
                      <span className="block text-xs text-faint">
                        {[t.place, t.screens > 1 ? `${t.screens} screens` : null].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    {DAY.map((k) => (
                      <td key={k} className={`${num} ${k === "collected" ? "font-semibold text-strong" : "text-body"}`}>
                        {shown(k, t[k])}
                        {k === "audience" && <Filled of={t} />}
                        {k === "shows" && t.waiting > 0 && <span className="block text-xs font-medium text-amber-700 dark:text-amber-300">{t.waiting} waiting</span>}
                      </td>
                    ))}
                    {RUN.map((k) => (
                      <td key={k} className={`${num} ${run} text-body`}>{shown(k, t[k])}</td>
                    ))}
                  </tr>
                ))}
                {groups.length > 1 && (
                  <tr className="border-b border-line bg-muted">
                    <td colSpan={lead} className="px-3 py-2.5 text-sm font-medium text-body">Total · {label}</td>
                    {cells(sumOf([...list]))}
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length > 0 && (
              <tr className="bg-chip">
                <td colSpan={lead} className="px-3 py-3 text-sm font-semibold text-strong">{everyRow ? "Total · all theatres" : "Total · theatres shown"}</td>
                {cells(total, true)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-faint">
        Gross is what the tickets sold for, GST included, and nett is that less the GST and the maintenance charge. Run total adds up every day so far, up to the day you picked.
        Click a theatre to see its shows on this day, enter or approve them, and how the money is shared.
      </p>
      {opened && (
        <TheatreDayDrawer movieId={movieId} theatreId={opened} date={data.date} onChanged={load} onClose={() => setOpened(null)} />
      )}
    </section>
  );
}

/** ‹ the day › : the day before, a list of the movie's days, and the day after. */
function DayPicker({ days, date, onChange }: { days: { date: string; name: string | null }[]; date: string; onChange: (date: string) => void }) {
  // Newest first.
  const i = days.findIndex((d) => d.date === date);
  const arrow = "rounded px-2.5 py-1 text-lg leading-none text-body hover:bg-chip disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-1">
      <button type="button" aria-label="Day before" disabled={i < 0 || i >= days.length - 1} onClick={() => onChange(days[i + 1].date)} className={arrow}>
        ‹
      </button>
      <select aria-label="Day" value={date} onChange={(e) => onChange(e.target.value)} className="bg-transparent px-1 py-1 text-sm font-semibold text-strong outline-none">
        {i < 0 && <option value={date}>{dayLabel(date)}</option>}
        {days.map((d) => (
          <option key={d.date} value={d.date}>{nameOf(d)}</option>
        ))}
      </select>
      <button type="button" aria-label="Day after" disabled={i <= 0} onClick={() => onChange(days[i - 1].date)} className={arrow}>
        ›
      </button>
    </div>
  );
}
