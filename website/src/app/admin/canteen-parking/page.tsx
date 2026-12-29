"use client";

import { use, useMemo, useState } from "react";
import type { OfficeShow } from "@/backend/shows/office";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { count, indiaDay, rs } from "@/frontend/common/format";
import { card, CHART, field, Metric, Notice, PageHead, primary, secondary, Segmented } from "@/frontend/common/ui";
import { downloadExcel } from "@/frontend/shows/excel";
import ShowList, { type GroupBy } from "@/frontend/shows/ShowList";
import { inTab, isWaiting, overSeats, sum, type StatusTab } from "@/frontend/shows/status";
import TicketsByClass from "@/frontend/shows/TicketsByClass";
import { ticketsSold } from "@/shared/lines";
import { REGIONS } from "@/shared/regions";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TABS: { key: StatusTab; name: string; about: string }[] = [
  { key: "all", name: "All shows", about: "Every show the theatres have sent." },
  {
    key: "waiting",
    name: "Waiting for approval",
    about: "Check each show's numbers, then approve it. Approving locks the show, so the theatre can't change it. If something looks wrong, open it and send it back with a note.",
  },
  { key: "sent_back", name: "Sent back", about: "The theatre's manager has the note and needs to correct these. They come back to Waiting once corrected." },
  { key: "approved", name: "Approved", about: "Checked and locked. If you find a mistake later, open the show and send it back." },
];

/** ?status= and ?from= open it on those shows, such as everything still waiting. */
export default function ShowsPage({ searchParams }: { searchParams: Promise<{ status?: string; from?: string }> }) {
  const asked = use(searchParams);
  const [from, setFrom] = useState(() => (DAY.test(asked.from ?? "") ? asked.from! : indiaDay(-6)));
  const [to, setTo] = useState(() => indiaDay());
  const [region, setRegion] = useState("");
  const [theatre, setTheatre] = useState("");
  const [movie, setMovie] = useState("");
  const [tab, setTab] = useState<StatusTab>(() => TABS.find((t) => t.key === asked.status)?.key ?? "all");
  const [by, setBy] = useState<GroupBy | "tickets">("theatre");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { data, error, loading, load } = useApi<{ shows: OfficeShow[]; truncated: boolean }>(
    `/api/shows?${new URLSearchParams({ from, to })}`,
    60_000
  );
  const shows = useMemo(() => data?.shows ?? [], [data]);

  const inRegion = shows.filter((s) => !region || s.region === region);
  const choices = (id: (s: OfficeShow) => string, name: (s: OfficeShow) => string) =>
    [...new Map(inRegion.map((s) => [id(s), name(s)]))].sort((a, b) => a[1].localeCompare(b[1]));
  const theatres = choices((s) => s.theatreId, (s) => s.theatreName);
  const movies = choices((s) => s.movieId, (s) => s.movieName);
  const inScope = inRegion.filter((s) => (!theatre || s.theatreId === theatre) && (!movie || s.movieId === movie));
  const rows = inScope.filter((s) => inTab(s, tab));
  const waiting = rows.filter(isWaiting);
  const ran = rows.filter((s) => !s.reason);
  const full = rows.filter(overSeats).length;

  async function decide(action: "approve" | "send_back", ids: string[], note = "") {
    setBusy(true);
    setProblem("");
    try {
      await api("/api/shows", { method: "POST", body: { action, ids, note } });
      await load();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const range = from === indiaDay() && to === indiaDay() ? "1" : from === indiaDay(-6) && to === indiaDay() ? "7" : from === indiaDay(-29) && to === indiaDay() ? "30" : "";

  return (
    <div className="space-y-5">
      <PageHead
        title="Shows"
        actions={
          <>
            <button onClick={load} className={secondary}>Refresh</button>
            <button
              onClick={() => downloadExcel(rows, `Shows ${from} to ${to}.xlsx`).catch((e) => setProblem(messageOf(e)))}
              disabled={!rows.length}
              className={secondary}
            >
              Download Excel
            </button>
          </>
        }
      >
        Every show&apos;s tickets, canteen, parking and other income, theatre by theatre, as their managers send them from the app. New ones appear here by
        themselves.
      </PageHead>

      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          value={range}
          options={[["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]]}
          onChange={(k) => {
            setFrom(indiaDay(1 - Number(k)));
            setTo(indiaDay());
          }}
        />
        <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={`${field} !w-auto`} />
        <input aria-label="To" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className={`${field} !w-auto`} />
        <select
          aria-label="Region"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value);
            setTheatre("");
            setMovie("");
          }}
          className={`${field} !w-auto max-w-56`}
        >
          <option value="">All regions</option>
          {REGIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select aria-label="Theatre" value={theatre} onChange={(e) => setTheatre(e.target.value)} className={`${field} !w-auto max-w-56`}>
          <option value="">All theatres</option>
          {theatres.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Movie" value={movie} onChange={(e) => setMovie(e.target.value)} className={`${field} !w-auto max-w-56`}>
          <option value="">All movies</option>
          {movies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>

      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {data?.truncated && <Notice tone="warn">Only the latest 5,000 shows are here, so the totals are too low. Choose fewer days.</Notice>}

      <div>
        <div className="flex gap-x-5 overflow-x-auto border-b border-line" aria-label="Status" role="group">
          {TABS.map((t) => (
            <button
              key={t.key}
              aria-pressed={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-medium ${tab === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-faint hover:text-body"}`}
            >
              {t.name} <span className="ml-1 rounded-full bg-chip px-2 py-0.5 text-xs tabular-nums">{count(inScope.filter((s) => inTab(s, t.key)).length)}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl flex-1 basis-80 text-sm text-body">{TABS.find((t) => t.key === tab)!.about}</p>
          {tab === "waiting" && waiting.length > 0 && (
            <button onClick={() => decide("approve", waiting.map((s) => s.id))} disabled={busy} className={primary}>Approve all {count(waiting.length)}</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Metric main label="Collected" value={rs(sum(rows, (s) => s.income))} />
        <Metric
          label="Tickets"
          value={rs(sum(rows, (s) => s.ticketTotal))}
          swatch={CHART.tickets}
          hint={`${count(sum(rows, (s) => ticketsSold(s.tickets)))} sold, GST ${rs(sum(rows, (s) => s.ticketGst))}`}
        />
        <Metric label="Canteen" value={rs(sum(rows, (s) => s.canteenTotal))} swatch={CHART.canteen} />
        <Metric label="Parking" value={rs(sum(rows, (s) => s.parkingTotal))} swatch={CHART.parking} />
        <Metric label="Other" value={rs(sum(rows, (s) => s.otherTotal))} swatch={CHART.other} />
        <Metric
          label="Shows"
          value={count(ran.length)}
          hint={[rows.length > ran.length && `${rows.length - ran.length} didn't run`, full && `${full} above seats`].filter(Boolean).join(", ")}
        />
      </div>

      <div className="max-w-full overflow-x-auto">
        <Segmented value={by} options={[["theatre", "By theatre"], ["day", "By day"], ["movie", "By movie"], ["tickets", "Tickets by class"]]} onChange={setBy} />
      </div>

      <div className={loading ? "opacity-60" : ""}>
        {rows.length === 0 ? (
          <p className={`${card} px-4 py-8 text-center text-sm text-faint`}>
            {loading ? "Loading…" : tab === "waiting" ? "Nothing is waiting for approval on these dates." : "No shows match these dates and filters."}
          </p>
        ) : by === "tickets" ? (
          <TicketsByClass shows={rows} />
        ) : (
          <ShowList shows={rows} by={by} openAll={tab === "waiting" || tab === "sent_back"} busy={busy} onDecide={decide} />
        )}
      </div>
    </div>
  );
}
