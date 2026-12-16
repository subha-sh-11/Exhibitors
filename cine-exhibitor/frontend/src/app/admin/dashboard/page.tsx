"use client";

import Link from "next/link";
import { useState } from "react";
import IncomeChart, { type DayIncome } from "@/components/IncomeChart";
import IncomeTable from "@/components/IncomeTable";
import { useIsAdmin } from "@/components/OfficeRole";
import { card, CHART, Metric, Notice, PageHead, secondary, Segmented } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Summary, Today } from "@/lib/exhibitor/shows";
import { count, indiaDay, rs } from "@/lib/format";

type Period = "1" | "7" | "30";

/** Every day of the period, so a day with no shows is a gap in the chart and not missing from it. */
function everyDay(summary: Summary, length: number): DayIncome[] {
  const known = new Map(summary.days.map((d) => [d.key, d]));
  return Array.from({ length }, (_, i) => {
    const day = indiaDay(i - length + 1);
    const { canteenTotal = 0, parkingTotal = 0, otherTotal = 0, income = 0 } = known.get(day) ?? {};
    return { day, canteenTotal, parkingTotal, otherTotal, income };
  });
}

export default function DashboardPage() {
  const admin = useIsAdmin();
  const [period, setPeriod] = useState<Period>("7");
  const length = Number(period);
  const { data, error, loading, load } = useApi<Summary & { today: Today }>(
    `/api/summary?from=${indiaDay(1 - length)}&to=${indiaDay()}`
  );
  const t = data?.total;
  const today = data?.today;

  return (
    <div className="space-y-5">
      <PageHead title="Dashboard" actions={<button onClick={load} className={secondary}>Refresh</button>}>
        What your theatres earned from canteen, parking and other income.
      </PageHead>
      <Segmented value={period} onChange={setPeriod} options={[["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]]} />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && loading && <p className="text-sm text-faint">Loading…</p>}

      {t && today && (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Metric label="Income" value={rs(t.income)} hint={`${count(t.shows)} ${t.shows === 1 ? "show" : "shows"}`} />
            <Metric label="Canteen" value={rs(t.canteenTotal)} swatch={CHART.canteen} />
            <Metric label="Parking" value={rs(t.parkingTotal)} swatch={CHART.parking} />
            <Metric label="Other" value={rs(t.otherTotal)} swatch={CHART.other} />
            <Metric label="Income per show" value={rs(t.shows ? Math.round(t.income / t.shows) : 0)} />
          </div>

          <div className={`${card} flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 text-sm text-body`}>
            <span>
              <b className="font-semibold text-strong">{today.entered} of {today.theatres}</b> theatres have entered shows today
            </span>
            <span>
              <b className="font-semibold text-strong">{today.closed}</b> {today.closed === 1 ? "has" : "have"} closed the day
            </span>
            {admin && today.covered < today.theatres && (
              <Link href="/admin/theatres" className="font-medium text-brand-700 hover:underline">
                {today.theatres - today.covered} {today.theatres - today.covered === 1 ? "theatre has" : "theatres have"} no representative
              </Link>
            )}
            {t.waiting > 0 && (
              <Link href="/admin/canteen-parking" className="font-medium text-brand-700 hover:underline">
                {count(t.waiting)} {t.waiting === 1 ? "show is" : "shows are"} waiting for approval
              </Link>
            )}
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
            <IncomeTable title="By theatre" first="Theatre" rows={data.theatres} empty="No shows entered in this period." />
          </div>
        </div>
      )}
    </div>
  );
}
