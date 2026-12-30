"use client";

import Link from "next/link";
import { useState } from "react";
import type { DailyList } from "@/backend/daily-report/rows";
import { messageOf, useApi } from "@/frontend/common/api";
import { downloadFile } from "@/frontend/common/download";
import { count, indiaDay, rs } from "@/frontend/common/format";
import { card, field, Notice, PageHead, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { REGIONS } from "@/shared/regions";
import { filledText } from "@/shared/seats";

const dayName = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The office's combined sheet for each day: one Excel file with a row for every show at every theatre. */
export default function DailyReportPage() {
  const [from, setFrom] = useState(() => indiaDay(-13));
  const [to, setTo] = useState(() => indiaDay());
  const [region, setRegion] = useState("");
  const [getting, setGetting] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const { data, error, loading } = useApi<DailyList>(`/api/daily-report?${new URLSearchParams({ from, to, region })}`, 60_000);

  async function download(date: string) {
    setGetting(date);
    setProblem("");
    try {
      await downloadFile(`/api/daily-report/${date}?${new URLSearchParams({ region })}`, `Daily report ${date}${region ? ` ${region}` : ""}.xlsx`);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setGetting(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHead title="Daily report">
        One Excel file for each day, with every show at every theatre: the screen's seats, tickets by rate, maintenance charge, GST, sharing, canteen and parking. It has what the
        managers have entered up to the moment you download it. Choose a region for a file with only its theatres.
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={`${field} !w-auto`} />
        <span className="text-sm text-faint">to</span>
        <input aria-label="To" type="date" value={to} min={from} max={indiaDay()} onChange={(e) => e.target.value && setTo(e.target.value)} className={`${field} !w-auto`} />
        <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)} className={`${field} !w-auto`}>
          <option value="">All regions</option>
          {REGIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>

      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[940px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Day</th>
              <th className={th}>Theatres in</th>
              <th className={thRight}>Shows</th>
              <th className={thRight}>Tickets</th>
              <th className={thRight}>Seats filled</th>
              <th className={thRight}>Ticket gross</th>
              <th className={thRight}>All GST</th>
              <th className={thRight}>Collected</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            {!data && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-faint">{loading ? "Loading…" : "Choose other dates."}</td>
              </tr>
            )}
            {data?.days.map((d) => (
              <tr key={d.date} className="border-b border-line last:border-0">
                <td className={`${td} whitespace-nowrap font-medium text-strong`}>
                  {dayName(d.date)}
                  {d.date === data.today && <span className="block text-xs font-normal text-faint">Today, so more may come in</span>}
                </td>
                <td className={td}>
                  {d.theatres ? `${count(d.theatres)} of ${count(Math.max(d.theatres, data.theatres))}` : <span className="text-faint">None</span>}
                  {(d.waiting > 0 || d.sentBack > 0) && (
                    <span className="block text-xs text-amber-700 dark:text-amber-300">
                      {[d.waiting && `${count(d.waiting)} to approve`, d.sentBack && `${count(d.sentBack)} sent back`].filter(Boolean).join(", ")}
                    </span>
                  )}
                </td>
                <td className={tdRight}>{count(d.shows)}</td>
                <td className={tdRight}>{count(d.sold)}</td>
                <td className={tdRight}>{filledText(d)}</td>
                <td className={tdRight}>{rs(d.gross)}</td>
                <td className={tdRight}>{rs(d.gst)}</td>
                <td className={`${tdRight} font-semibold text-strong`}>{rs(d.collected)}</td>
                <td className="px-4 py-1.5 text-right">
                  <button
                    onClick={() => download(d.date)}
                    disabled={getting !== null}
                    aria-label={`Download Excel for ${dayName(d.date)}`}
                    className={`${secondary} whitespace-nowrap`}
                  >
                    {getting === d.date ? "Making it…" : "Download Excel"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="max-w-3xl text-xs text-faint">
        GST is inside the amounts: 5% on the canteen and on tickets of ₹105 or less, and 18% on dearer tickets, 3D shows, parking and the maintenance charge. Half
        is SGST and half CGST. Set a theatre&apos;s maintenance charge and rent on{" "}
        <Link href="/admin/theatres" className="font-medium text-brand-700 hover:underline">Theatres</Link>.
      </p>
    </div>
  );
}
