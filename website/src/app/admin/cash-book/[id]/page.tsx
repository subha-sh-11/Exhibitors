"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { CashBook, MoneyOut } from "@/backend/cash-book/book";
import CashDayCard from "@/frontend/cash-book/CashDayCard";
import MoneyOutDrawer from "@/frontend/cash-book/MoneyOutDrawer";
import StartingCash from "@/frontend/cash-book/StartingCash";
import { messageOf, useApi } from "@/frontend/common/api";
import { downloadFile } from "@/frontend/common/download";
import { dayLabel, rs, shortDay } from "@/frontend/common/format";
import { card, field, Metric, Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import { ONLINE } from "@/shared/lines";

/** One theatre's cash book: each day's money in on one side and money out on the other. */
export default function CashBookPage() {
  const { id } = useParams<{ id: string }>();
  const [range, setRange] = useState({ from: "", to: "" });
  const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString();
  const { data, error, load } = useApi<CashBook>(`/api/cash-book/${id}${query ? `?${query}` : ""}`, 60_000);
  /** What the money out form has open: "new", or the one being corrected. */
  const [form, setForm] = useState<"new" | MoneyOut | null>(null);
  const [saved, setSaved] = useState("");
  const [problem, setProblem] = useState("");
  const [downloading, setDownloading] = useState(false);

  const back = <Link href="/admin/cash-book" className="text-sm font-medium text-brand-700 hover:underline">All cash books</Link>;
  if (!data) {
    return (
      <div className="space-y-4">
        {back}
        {error ? <Notice tone="error">{error}</Notice> : <p className="text-sm text-faint">Loading…</p>}
        {error && query && <button onClick={() => setRange({ from: "", to: "" })} className={secondary}>Show this month</button>}
      </div>
    );
  }
  const { theatre, start, total, days, removed, from, to, today } = data;

  async function download() {
    setDownloading(true);
    setProblem("");
    try {
      await downloadFile(`/api/cash-book/${id}/excel?from=${from}&to=${to}`, `Cash book ${theatre.name} ${from} to ${to}.xlsx`);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-5">
      {back}
      <PageHead
        title={`${theatre.name} cash book`}
        actions={
          <>
            <button onClick={download} disabled={downloading} className={secondary}>{downloading ? "Making the file…" : "Download Excel"}</button>
            {!theatre.deleted && <button onClick={() => setForm("new")} className={primary}>Add money out</button>}
          </>
        }
      >
        {[...new Set([theatre.place, theatre.region].filter(Boolean))].join(", ")}. Each day opens with the cash the day before closed at.
      </PageHead>
      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {saved && <Notice tone="ok">{saved}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && setRange({ from: e.target.value, to })} className={`${field} !w-auto`} />
        <span className="text-sm text-faint">to</span>
        <input aria-label="To" type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setRange({ from, to: e.target.value })} className={`${field} !w-auto`} />
      </div>
      <StartingCash
        key={start.amount}
        theatreId={theatre.id}
        start={start}
        locked={theatre.deleted}
        onSaved={async () => {
          setSaved("Starting cash saved.");
          await load();
        }}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label="Opening cash" value={rs(total.opening)} hint={`Start of ${shortDay(from)}`} />
        <Metric label="Cash in" value={rs(total.cashIn)} hint="From the shows" />
        <Metric label="Money out" value={rs(total.moneyOut)} />
        <Metric main label={to === today ? "Cash now" : "Closing cash"} value={rs(total.closing)} hint={to === today ? "Should be at the theatre" : `End of ${shortDay(to)}`} />
        <Metric label="Paid online" value={rs(total.online)} hint="Not in the cash" />
      </div>
      {total.online > 0 && (
        <section className={`${card} flex flex-wrap items-baseline gap-x-8 gap-y-2 px-4 py-3 text-sm`}>
          <h2 className="font-semibold text-strong">Paid online by</h2>
          {ONLINE.map((o) => (
            <span key={o.key} className="text-faint">
              {o.title} <b className="tabular-nums text-strong">{rs(data.onlineBy[o.key])}</b>
            </span>
          ))}
        </section>
      )}
      {total.closing < 0 && <Notice tone="warn">More cash went out than came in. Check for a show that hasn&apos;t been entered, or a wrong amount.</Notice>}

      {days.length ? (
        days.map((d, i) => <CashDayCard key={d.date} day={d} isToday={d.date === today} open={i === 0} onEdit={theatre.deleted ? undefined : setForm} />)
      ) : (
        <p className={`${card} px-4 py-8 text-center text-sm text-faint`}>No shows and no money out on these days.</p>
      )}

      {removed.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-strong">Corrected or removed ({removed.length})</summary>
          <ul className="border-t border-line">
            {removed.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0">
                <span className="min-w-0">
                  <span className="text-body">{[r.title, r.note].filter(Boolean).join(": ")}</span>
                  <span className="block text-xs text-faint">
                    {dayLabel(r.date)}, entered by {r.enteredBy}, {r.corrected ? "corrected" : "removed"} by {r.removedBy}
                  </span>
                </span>
                <span className="tabular-nums text-faint line-through">{rs(r.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {form && (
        <MoneyOutDrawer
          theatre={theatre}
          entry={form === "new" ? null : form}
          today={today}
          onClose={() => setForm(null)}
          onSaved={async (message) => {
            setForm(null);
            setSaved(message);
            await load();
          }}
        />
      )}
    </div>
  );
}
