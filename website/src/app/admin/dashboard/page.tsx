"use client";

import Link from "next/link";
import { useState } from "react";
import type { Summary, Today } from "@/backend/shows/office";
import type { CashBookRow } from "@/backend/cash-book/book";
import { useApi } from "@/frontend/common/api";
import { count, indiaDay, rs } from "@/frontend/common/format";
import { useWho } from "@/frontend/common/SignedIn";
import { card, CHART, Metric, Notice, PageHead, secondary, Segmented } from "@/frontend/common/ui";
import IncomeChart, { type DayIncome } from "@/frontend/dashboard/IncomeChart";
import IncomeTable from "@/frontend/dashboard/IncomeTable";
import TodoCard from "@/frontend/dashboard/TodoCard";
import { round2 } from "@/shared/money";
import { filledText } from "@/shared/seats";

type Period = "1" | "7" | "30";

/** Every day of the period, so a day with no shows is a gap in the chart and not missing from it. */
function everyDay(summary: Summary, length: number): DayIncome[] {
  const known = new Map(summary.days.map((d) => [d.key, d]));
  return Array.from({ length }, (_, i) => {
    const day = indiaDay(i - length + 1);
    const { ticketTotal = 0, canteenTotal = 0, parkingTotal = 0, otherTotal = 0, income = 0 } = known.get(day) ?? {};
    return { day, ticketTotal, canteenTotal, parkingTotal, otherTotal, income };
  });
}

export default function DashboardPage() {
  const { name } = useWho();
  const [period, setPeriod] = useState<Period>("7");
  const length = Number(period);
  const { data, error, loading, load } = useApi<Summary & { today: Today }>(
    `/api/summary?from=${indiaDay(1 - length)}&to=${indiaDay()}`,
    60_000
  );
  const { data: cash } = useApi<{ books: CashBookRow[] }>("/api/cash-book", 60_000);
  const cashLeft = round2((cash?.books ?? []).reduce((n, a) => n + a.closing, 0));
  const t = data?.total;
  const today = data?.today;

  return (
    <div className="space-y-5">
      <PageHead title={name ? `Hello, ${name}` : "Dashboard"} actions={<button onClick={load} className={secondary}>Refresh</button>}>
        What your theatres collected, and what&apos;s waiting for you.
      </PageHead>
      <TodoCard />
      <Segmented value={period} onChange={setPeriod} options={[["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]]} />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && loading && <p className="text-sm text-faint">Loading…</p>}

      {t && today && (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Metric main label="Collected" value={rs(t.income)} hint={`${count(t.shows)} ${t.shows === 1 ? "show" : "shows"}`} />
            <Metric label="Tickets" value={rs(t.ticketTotal)} swatch={CHART.tickets} hint={`${count(t.sold)} sold${t.seats ? `, ${filledText(t)} of seats` : ""}`} />
            <Metric label="Canteen" value={rs(t.canteenTotal)} swatch={CHART.canteen} />
            <Metric label="Parking" value={rs(t.parkingTotal)} swatch={CHART.parking} />
            <Metric label="Other" value={rs(t.otherTotal)} swatch={CHART.other} />
            <Metric label="Collected per show" value={rs(t.shows ? Math.round(t.income / t.shows) : 0)} />
          </div>

          <div className={`${card} flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 text-sm text-body`}>
            <span>
              <b className="font-semibold text-strong">{today.entered} of {today.theatres}</b> theatres have entered shows today
            </span>
            <span>
              <b className="font-semibold text-strong">{today.closed}</b> {today.closed === 1 ? "has" : "have"} closed the day
            </span>
            {!!cash?.books.length && (
              <Link href="/admin/cash-book" className="font-medium text-brand-700 hover:underline">{rs(cashLeft)} cash at the theatres</Link>
            )}
            <span className="text-faint">Ticket amounts include GST.</span>
          </div>

          {length > 1 && <IncomeChart days={everyDay(data, length)} />}
          <div className="grid gap-5 2xl:grid-cols-2">
            <IncomeTable
              title="By movie"
              first="Movie"
              rows={data.movies}
              empty="No shows entered in this period."
              href={(r) => `/admin/movies/${r.key}`}
            />
            <IncomeTable title="By region" first="Region" rows={data.regions} empty="No shows entered in this period." />
            <IncomeTable title="By theatre" first="Theatre" rows={data.theatres} empty="No shows entered in this period." />
          </div>
        </div>
      )}
    </div>
  );
}
