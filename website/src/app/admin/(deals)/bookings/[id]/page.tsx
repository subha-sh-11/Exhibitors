"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { BookingDetail } from "@/backend/bookings";
import BookingForm from "@/frontend/bookings/BookingForm";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { count, dayLabel, rs, shortDay } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, danger, field, Metric, Notice, PageHead, primary, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { weekOf } from "@/shared/deals";
import { round2 } from "@/shared/money";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default function BookingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const runs = useCan("run");
  const { data, error, setData } = useApi<BookingDetail>(`/api/bookings/${id}`);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");
  const [leftOut, setLeftOut] = useState<string[]>([]);

  async function remove() {
    if (!confirm("Delete this booking?")) return;
    try {
      await api(`/api/bookings/${id}`, { method: "DELETE" });
      router.push("/admin/bookings");
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-faint">Loading…</p>;
  const { booking: b, days, fromShows } = data;
  const counted = new Set([...days, ...fromShows].map((d) => d.date)).size;
  const w = b.working;

  return (
    <div className="space-y-5">
      <Link href="/admin/bookings" className="text-sm font-medium text-brand-700 hover:underline">All bookings</Link>
      <PageHead
        title={`${b.movieName} at ${b.theatreName}`}
        actions={
          runs && !editing && (
            <>
              <button onClick={() => setEditing(true)} className={secondary}>Edit booking</button>
              {!counted && <button onClick={remove} className={danger}>Delete</button>}
            </>
          )
        }
      >
        From <Link href={`/admin/distributors/${b.distributorId}`} className="font-medium text-brand-700 hover:underline">{b.distributorName}</Link>,{" "}
        {dayLabel(b.startsOn)} {b.endsOn ? `to ${dayLabel(b.endsOn)}` : "onwards"}. {b.termsText}.
        {b.note && ` ${b.note}`}
      </PageHead>
      {problem && <Notice tone="error">{problem}</Notice>}
      {leftOut.length > 0 && (
        <Notice tone="warn">
          Shows sold tickets on {leftOut.slice(0, 7).map(shortDay).join(", ")}
          {leftOut.length > 7 ? ` and ${leftOut.length - 7} more days` : ""}, which these dates leave out. They add no film hire unless
          another booking covers them.
        </Notice>
      )}
      {editing && (
        <div className={`${card} p-5`}>
          <BookingForm
            booking={b}
            onCancel={() => setEditing(false)}
            onSaved={(d) => {
              if (d) {
                const { startsOn, endsOn } = d.booking;
                setLeftOut(fromShows.map((x) => x.date).filter((x) => x < startsOn || (endsOn && x > endsOn)));
                setData(d);
              }
              setEditing(false);
            }}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label="Gross" value={rs(w.gross)} hint={`${count(counted)} ${counted === 1 ? "day" : "days"}`} />
        <Metric label="Nett" value={rs(w.nett)} hint="Gross less ticket GST" />
        <Metric label="Film hire" value={rs(w.hire)} hint="To the distributor" />
        <Metric label="GST on hire" value={rs(w.gst)} hint={`${b.terms.gstRate}%`} />
        <Metric label="Theatre keeps" value={rs(round2(w.nett - w.hire))} hint="Nett less film hire" />
      </div>

      <Collections key={b.startsOn} detail={data} onSaved={setData} />

      <section className={`${card} overflow-hidden`}>
        <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">Film hire, week by week</h3>
        {w.lines.length === 0 ? (
          <p className="px-4 py-6 text-sm text-faint">Nothing is owed yet. It starts with the first show&apos;s tickets.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Week</th>
                  <th className={thRight}>Days</th>
                  <th className={thRight}>Nett</th>
                  <th className={th}>Worked out as</th>
                  <th className={thRight}>Film hire</th>
                  <th className={thRight}>GST</th>
                  <th className={thRight}>Total</th>
                </tr>
              </thead>
              <tbody>
                {w.lines.map((l) => (
                  <tr key={l.week} className="border-b border-line last:border-0">
                    <td className={`${td} font-medium text-strong`}>{l.week ? `Week ${l.week}` : "At the start"}</td>
                    <td className={tdRight}>{l.week ? l.days : ""}</td>
                    <td className={tdRight}>{l.week ? rs(l.nett) : ""}</td>
                    <td className={td}>{l.basis}</td>
                    <td className={tdRight}>{rs(l.hire)}</td>
                    <td className={tdRight}>{rs(l.gst)}</td>
                    <td className={`${tdRight} font-semibold text-strong`}>{rs(l.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

type Draft = Record<string, { gross: string; gst: string }>;
const digits = (v: string) => v.replace(/[^\d.]/g, "");

/** A week of the run at a time: what each day's shows sold, and the office's own figure where it differs. */
function Collections({ detail, onSaved }: { detail: BookingDetail; onSaved: (d: BookingDetail) => void }) {
  const { booking: b, days, fromShows, shows, today } = detail;
  const pays = useCan("money");
  const last = b.endsOn && b.endsOn < today ? b.endsOn : today;
  const weeks = last < b.startsOn ? 0 : weekOf(b.startsOn, last);
  const [week, setWeek] = useState(Math.max(1, weeks));
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const saved = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const sold = useMemo(() => new Map(fromShows.map((d) => [d.date, d])), [fromShows]);
  useEffect(() => setDraft({}), [days]);
  // A shorter run after an edit can leave the chosen week behind.
  const showing = Math.min(week, Math.max(1, weeks));

  const valueOf = (date: string) => {
    const s = saved.get(date);
    return draft[date] ?? { gross: s ? String(s.gross) : "", gst: s?.gst ? String(s.gst) : "" };
  };
  const edit = (date: string, patch: Partial<Draft[string]>) => {
    setMessage(null);
    setDraft((d) => ({ ...d, [date]: { ...valueOf(date), ...patch } }));
  };
  const missing = Object.keys(shows).filter((d) => !saved.has(d) && !sold.has(d)).sort();

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const body = { days: Object.entries(draft).map(([date, v]) => ({ date, ...v })) };
      onSaved(await api<BookingDetail>(`/api/bookings/${b.id}/collections`, { method: "PUT", body }));
      setMessage({ tone: "ok", text: "Saved. The film hire below is up to date." });
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  const first = addDays(b.startsOn, (showing - 1) * 7);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(first, i)).filter((d) => d <= last);

  return (
    <section className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-strong">Daily collection</h3>
          <p className="text-sm text-faint">Added up from each show&apos;s tickets. {pays ? "Type a figure only where the theatre's DCR differs, and clear it to go back to the shows." : "The accountant types a figure where the theatre's DCR differs."}</p>
        </div>
        {weeks > 1 && (
          <select aria-label="Week" className={`${field} !w-auto`} value={showing} onChange={(e) => setWeek(Number(e.target.value))}>
            {Array.from({ length: weeks }, (_, i) => (
              <option key={i} value={i + 1}>Week {i + 1}, from {shortDay(addDays(b.startsOn, i * 7))}</option>
            ))}
          </select>
        )}
      </div>
      {!weeks ? (
        <p className="px-4 py-6 text-sm text-faint">The run starts on {dayLabel(b.startsOn)}.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Day</th>
                  <th className={thRight}>Shows</th>
                  <th className={thRight}>Tickets in the app</th>
                  <th className={thRight}>DCR gross ₹</th>
                  <th className={thRight}>DCR GST ₹</th>
                  <th className={thRight}>Nett</th>
                </tr>
              </thead>
              <tbody>
                {dates.map((date) => {
                  const v = valueOf(date);
                  const app = sold.get(date);
                  const used = v.gross ? { gross: Number(v.gross), gst: Number(v.gst || 0) } : app;
                  return (
                    <tr key={date} className="border-b border-line last:border-0">
                      <td className={td}>{dayLabel(date)}</td>
                      <td className={tdRight}>{shows[date] ?? 0}</td>
                      <td className={tdRight}>
                        {app ? rs(app.gross) : ""}
                        {app && <div className="text-xs text-faint">GST {rs(app.gst)}</div>}
                      </td>
                      <td className="px-4 py-1.5">
                        <input aria-label={`Gross on ${dayLabel(date)}`} className={`${field} ml-auto block !w-36 text-right`} inputMode="decimal" disabled={!pays} value={v.gross} onChange={(e) => edit(date, { gross: digits(e.target.value) })} />
                      </td>
                      <td className="px-4 py-1.5">
                        <input aria-label={`GST on ${dayLabel(date)}`} className={`${field} ml-auto block !w-32 text-right`} inputMode="decimal" disabled={!pays} value={v.gst} onChange={(e) => edit(date, { gst: digits(e.target.value) })} />
                      </td>
                      <td className={`${tdRight} font-medium text-strong`}>{used ? rs(round2(used.gross - used.gst)) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 border-t border-line px-4 py-3">
            {missing.length > 0 && (
              <Notice tone="warn">
                Shows were entered with no tickets on {missing.slice(0, 7).map(shortDay).join(", ")}
                {missing.length > 7 ? ` and ${missing.length - 7} more days` : ""}.
              </Notice>
            )}
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            {pays && <button onClick={save} disabled={busy || !Object.keys(draft).length} className={primary}>{busy ? "Saving…" : "Save DCR figures"}</button>}
          </div>
        </>
      )}
    </section>
  );
}
