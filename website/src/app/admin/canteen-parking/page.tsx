"use client";

import { Fragment, use, useMemo, useState } from "react";
import type { OfficeShow } from "@/backend/shows/office";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { clock, count, dayLabel, indiaDay, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, CHART, field, Metric, Notice, PageHead, primary, secondary, Segmented, StatusBadge, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { lineAmount, parkingOverSlots, ticketsSold, vehiclesParked } from "@/shared/lines";

const isWaiting = (s: OfficeShow) => s.status === "SUBMITTED" || s.status === "DID_NOT_RUN";
/** More tickets than the screen has seats. A screen with no seats set is never over. */
const overSeats = (s: OfficeShow) => s.seats > 0 && ticketsSold(s.tickets) > s.seats;
const sum = (shows: OfficeShow[], pick: (s: OfficeShow) => number) => Math.round(shows.reduce((n, s) => n + pick(s), 0) * 100) / 100;

type ByName = { name: string; sold: number; amount: number; low: number; high: number };
type Priced = { name: string; price: number | null; sold: number | null };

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

async function downloadExcel(rows: OfficeShow[], name: string) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const add = (title: string, head: string[], body: (string | number)[][]) =>
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([head, ...body]), title);
  const show = (s: OfficeShow) => [s.date, s.label, clock(s.time), s.theatreName, s.screenName, s.movieName];
  const showHead = ["Date", "Show", "Time", "Theatre", "Screen", "Movie"];
  const status = { SUBMITTED: "Waiting", DID_NOT_RUN: "Waiting", APPROVED: "Approved", SENT_BACK: "Sent back" };

  add("Shows", [...showHead, "Tickets sold", "Seats", "Tickets", "GST in tickets", "Canteen", "Parking", "Other", "Collected", "Status", "Didn't run because", "Entered by"], [
    ...rows.map((s) => [
      ...show(s), ticketsSold(s.tickets), s.seats || "", s.ticketTotal, s.ticketGst, s.canteenTotal, s.parkingTotal, s.otherTotal, s.income, status[s.status], s.reason ?? "", s.enteredBy ?? "",
    ]),
    ["Total", "", "", "", "", "", sum(rows, (s) => ticketsSold(s.tickets)), "", sum(rows, (s) => s.ticketTotal), sum(rows, (s) => s.ticketGst), sum(rows, (s) => s.canteenTotal), sum(rows, (s) => s.parkingTotal), sum(rows, (s) => s.otherTotal), sum(rows, (s) => s.income), "", "", ""],
  ]);
  for (const [title, key] of [["Tickets", "tickets"], ["Canteen", "canteen"], ["Other income", "other"]] as const) {
    add(title, [...showHead, key === "tickets" ? "Seat class" : "Item", "Price", "Sold", "Amount"],
      rows.flatMap((s) => s[key].filter((l) => l.qty).map((l) => [...show(s), l.item, l.price ?? "", l.qty ?? 0, lineAmount(l.price, l.qty)])));
  }
  add("Parking", [...showHead, "Vehicle", "Rate", "Vehicles", "Spaces", "Amount"],
    rows.flatMap((s) => s.parking.filter((l) => l.vehicles).map((l) => [...show(s), l.type, l.rate ?? "", l.vehicles ?? 0, l.slots ?? "", lineAmount(l.rate, l.vehicles)])));
  XLSX.writeFile(book, name);
}

type Status = "all" | "waiting" | "sent_back" | "approved";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** ?status= and ?from= open it on those shows, such as everything still waiting. */
export default function CanteenParkingPage({ searchParams }: { searchParams: Promise<{ status?: string; from?: string }> }) {
  const asked = use(searchParams);
  const runs = useCan("run");
  const [from, setFrom] = useState(() => (DAY.test(asked.from ?? "") ? asked.from! : indiaDay(-6)));
  const [to, setTo] = useState(() => indiaDay());
  const [theatre, setTheatre] = useState("");
  const [movie, setMovie] = useState("");
  const [status, setStatus] = useState<Status>(() => (["waiting", "sent_back", "approved"] as const).find((s) => s === asked.status) ?? "all");
  const [open, setOpen] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { data, error, loading, load } = useApi<{ shows: OfficeShow[]; truncated: boolean }>(
    `/api/shows?${new URLSearchParams({ from, to })}`,
    60_000
  );
  const shows = useMemo(() => data?.shows ?? [], [data]);

  const choices = (id: (s: OfficeShow) => string, name: (s: OfficeShow) => string) =>
    [...new Map(shows.map((s) => [id(s), name(s)]))].sort((a, b) => a[1].localeCompare(b[1]));
  const theatres = choices((s) => s.theatreId, (s) => s.theatreName);
  const movies = choices((s) => s.movieId, (s) => s.movieName);
  const inScope = shows.filter((s) => (!theatre || s.theatreId === theatre) && (!movie || s.movieId === movie));
  const rows = inScope.filter(
    (s) =>
      status === "all" ||
      (status === "waiting" ? isWaiting(s) : s.status === (status === "approved" ? "APPROVED" : "SENT_BACK"))
  );
  const waiting = rows.filter(isWaiting);
  const ran = rows.filter((s) => !s.reason);
  const over = rows.filter((s) => parkingOverSlots(s.parking).length).length;
  const full = rows.filter(overSeats).length;

  const boxes = [
    { title: "Tickets by class", sold: "Sold", rows: byName(rows.flatMap((s) => s.tickets.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
    { title: "Canteen by item", sold: "Sold", rows: byName(rows.flatMap((s) => s.canteen.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
    { title: "Parking by vehicle", sold: "Vehicles", rows: byName(rows.flatMap((s) => s.parking.map((l) => ({ name: l.type, price: l.rate, sold: l.vehicles })))) },
    { title: "Other income by item", sold: "Number", rows: byName(rows.flatMap((s) => s.other.map((l) => ({ name: l.item, price: l.price, sold: l.qty })))) },
  ].filter((b) => b.rows.length);

  async function decide(action: "approve" | "send_back", ids: string[]) {
    setBusy(true);
    setProblem("");
    try {
      await api("/api/shows", { method: "POST", body: { action, ids, note } });
      setNote("");
      setOpen("");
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
            {runs && (
              <button onClick={() => decide("approve", waiting.map((s) => s.id))} disabled={busy || !waiting.length} className={primary}>
                Approve {waiting.length ? count(waiting.length) : ""} waiting
              </button>
            )}
          </>
        }
      >
        Every show&apos;s tickets, canteen, parking and other income, as sent from the app. New ones appear here by themselves.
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
        <select aria-label="Theatre" value={theatre} onChange={(e) => setTheatre(e.target.value)} className={`${field} !w-auto max-w-56`}>
          <option value="">All theatres</option>
          {theatres.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Movie" value={movie} onChange={(e) => setMovie(e.target.value)} className={`${field} !w-auto max-w-56`}>
          <option value="">All movies</option>
          {movies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status)} className={`${field} !w-auto`}>
          <option value="all">Any status</option>
          <option value="waiting">Waiting</option>
          <option value="sent_back">Sent back</option>
          <option value="approved">Approved</option>
        </select>
      </div>

      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {data?.truncated && <Notice tone="warn">Only the latest 5,000 shows are here, so the totals are too low. Choose fewer days.</Notice>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Metric label="Collected" value={rs(sum(rows, (s) => s.income))} />
        <Metric
          label="Tickets"
          value={rs(sum(rows, (s) => s.ticketTotal))}
          swatch={CHART.tickets}
          hint={`${count(sum(rows, (s) => ticketsSold(s.tickets)))} sold, GST ${rs(sum(rows, (s) => s.ticketGst))}`}
        />
        <Metric label="Canteen" value={rs(sum(rows, (s) => s.canteenTotal))} swatch={CHART.canteen} />
        <Metric
          label="Parking"
          value={rs(sum(rows, (s) => s.parkingTotal))}
          swatch={CHART.parking}
          hint={`${count(sum(rows, (s) => vehiclesParked(s.parking)))} vehicles`}
        />
        <Metric label="Other" value={rs(sum(rows, (s) => s.otherTotal))} swatch={CHART.other} />
        <Metric
          label="Shows"
          value={count(ran.length)}
          hint={[rows.length > ran.length && `${rows.length - ran.length} didn't run`, over && `${over} above parking spaces`, full && `${full} above seats`].filter(Boolean).join(", ")}
        />
      </div>

      {boxes.length > 0 && (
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
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[1060px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Show</th>
              <th className={th}>Theatre</th>
              <th className={th}>Movie</th>
              <th className={thRight}>Tickets</th>
              <th className={thRight}>Canteen</th>
              <th className={thRight}>Parking</th>
              <th className={thRight}>Other</th>
              <th className={thRight}>Collected</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody className={loading ? "opacity-60" : ""}>
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-faint">
                  {loading ? "Loading…" : "No shows match these dates and filters."}
                </td>
              </tr>
            )}
            {rows.map((s) => (
              <Fragment key={s.id}>
                <tr
                  onClick={() => {
                    setOpen(open === s.id ? "" : s.id);
                    setNote("");
                  }}
                  className="cursor-pointer border-b border-line hover:bg-muted"
                >
                  <td className={td}>
                    <button aria-expanded={open === s.id} className="text-left font-medium text-strong">{dayLabel(s.date)}</button>
                    <div className="text-xs text-faint">{s.label}, {clock(s.time)}</div>
                  </td>
                  <td className={td}>
                    <div className="font-medium text-strong">{s.theatreName}</div>
                    <div className="text-xs text-faint">{s.screenName}</div>
                  </td>
                  <td className={td}>{s.movieName}</td>
                  {s.reason ? (
                    <td colSpan={5} className={`${td} text-right italic`}>Didn&apos;t run: {s.reason}</td>
                  ) : (
                    <>
                      <td className={tdRight}>
                        {rs(s.ticketTotal)}
                        <div className={`text-xs ${overSeats(s) ? "font-medium text-amber-700 dark:text-amber-300" : "text-faint"}`}>
                          {count(ticketsSold(s.tickets))} {overSeats(s) ? `sold, only ${count(s.seats)} seats` : s.seats ? `of ${count(s.seats)} seats` : "sold"}
                        </div>
                      </td>
                      <td className={tdRight}>{rs(s.canteenTotal)}</td>
                      <td className={tdRight}>
                        {rs(s.parkingTotal)}
                        {parkingOverSlots(s.parking).length > 0 && <div className="text-xs font-medium text-amber-700 dark:text-amber-300">Above spaces</div>}
                      </td>
                      <td className={tdRight}>{rs(s.otherTotal)}</td>
                      <td className={`${tdRight} font-semibold text-strong`}>{rs(s.income)}</td>
                    </>
                  )}
                  <td className={td}><StatusBadge status={s.status} /></td>
                </tr>
                {open === s.id && (
                  <tr className="border-b border-line bg-muted">
                    <td colSpan={9} className="px-4 py-4">
                      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                        <Lines title="Tickets" rows={s.tickets.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
                        <Lines title="Canteen" rows={s.canteen.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
                        <Lines title="Parking" rows={s.parking.map((l) => ({ name: l.type, price: l.rate, sold: l.vehicles, spaces: l.slots }))} />
                        <Lines title="Other income" rows={s.other.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
                      </div>
                      <p className="mt-4 text-xs text-faint">
                        {s.enteredBy ? `Entered by ${s.enteredBy}` : ""}
                        {s.enteredByPhone && (
                          <>, <a href={`tel:${s.enteredByPhone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand-700 hover:underline">{s.enteredByPhone}</a></>
                        )}
                        {s.enteredBy ? "." : ""}
                        {s.status === "APPROVED" && s.decidedBy ? ` Approved by ${s.decidedBy}.` : ""}
                        {s.timeReason ? ` Start time moved: ${s.timeReason}.` : ""}
                        {s.status === "SENT_BACK" && s.note ? ` Sent back${s.decidedBy ? ` by ${s.decidedBy}` : ""}: ${s.note}` : ""}
                      </p>
                      {runs && s.status !== "SENT_BACK" && (
                        <form
                          className="mt-3 flex flex-wrap gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            decide("send_back", [s.id]);
                          }}
                        >
                          {isWaiting(s) && (
                            <button type="button" disabled={busy} onClick={() => decide("approve", [s.id])} className={primary}>Approve</button>
                          )}
                          <input
                            aria-label="What should be corrected"
                            value={note}
                            maxLength={300}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder={`What should ${s.enteredBy || "they"} correct?`}
                            className={`${field} max-w-sm`}
                          />
                          <button type="submit" disabled={busy || !note.trim()} className={secondary}>Send back</button>
                        </form>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Lines({ title, rows }: { title: string; rows: (Priced & { spaces?: number | null })[] }) {
  const sold = rows.filter((r) => r.sold);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-strong">{title}</p>
      {!sold.length && <p className="text-sm text-faint">Nothing sold.</p>}
      {sold.map((r) => (
        <p key={r.name} className="flex justify-between gap-3 py-0.5 text-sm text-body">
          <span>
            {r.name}, {rs(r.price ?? 0)} × {count(r.sold ?? 0)}
            {r.spaces ? <span className="text-faint"> of {count(r.spaces)} spaces</span> : null}
          </span>
          <span className="tabular-nums text-strong">{rs(lineAmount(r.price, r.sold))}</span>
        </p>
      ))}
    </div>
  );
}
