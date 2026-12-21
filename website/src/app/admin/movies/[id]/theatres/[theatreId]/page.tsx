"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { use } from "react";
import type { MovieInfo } from "@/backend/movies";
import type { Summary } from "@/backend/shows/office";
import type { TheatreInfo } from "@/backend/theatres";
import { useApi } from "@/frontend/common/api";
import { count, dayLabel, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { CHART, Metric, Notice, PageHead } from "@/frontend/common/ui";
import IncomeTable from "@/frontend/dashboard/IncomeTable";
import { MovieBookings, MoviePrices } from "@/frontend/movies/MovieSections";
import { round2 } from "@/shared/money";

/** "Premiere", then Day 1, Day 2 from the release date. */
function dayName(day: string, releaseOn: string | null) {
  if (!releaseOn) return dayLabel(day);
  const n = Math.round((Date.parse(day) - Date.parse(releaseOn)) / 86_400_000) + 1;
  return `${n < 1 ? "Premiere" : `Day ${n}`}, ${dayLabel(day)}`;
}

/** One movie at one theatre: what it collected there, who supplied it, its prices there, and each day. ?date= is the day to go back to. */
export default function MovieTheatrePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { id, theatreId } = useParams<{ id: string; theatreId: string }>();
  const { date } = use(searchParams);
  const runs = useCan("run");
  const deals = useCan("run", "money");
  const { data: movieData, error } = useApi<{ movie: MovieInfo }>(`/api/movies/${id}`);
  const { data: theatreData, error: theatreError } = useApi<{ theatre: TheatreInfo }>(`/api/theatres/${encodeURIComponent(theatreId)}`);
  const { data: summary } = useApi<Summary>(`/api/summary?movieId=${encodeURIComponent(id)}&theatreId=${encodeURIComponent(theatreId)}`, 30_000);
  const movie = movieData?.movie;
  const theatre = theatreData?.theatre;
  const back = `/admin/movies/${encodeURIComponent(id)}${date ? `?date=${date}` : ""}`;

  if (error || theatreError) return <Notice tone="error">{error || theatreError}</Notice>;
  if (!movie || !theatre) return <p className="text-sm text-faint">Loading…</p>;
  const t = summary?.total;
  const screens = theatre.screens.length;

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-sm font-medium" aria-label="Back to">
        <Link href="/admin/movies" className="text-brand-700 hover:underline">All movies</Link>
        <span className="text-faint">/</span>
        <Link href={back} className="text-brand-700 hover:underline">{movie.name}</Link>
      </nav>
      <PageHead title={theatre.name}>
        {[
          [theatre.centre, theatre.district].filter(Boolean).join(", "),
          screens ? `${screens} ${screens === 1 ? "screen" : "screens"}` : null,
          `${movie.name}${movie.language ? `, ${movie.language}` : ""}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </PageHead>

      {t && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Metric label="Collected" value={rs(t.income)} />
          <Metric label="Tickets" value={rs(t.ticketTotal)} swatch={CHART.tickets} hint={`GST ${rs(t.ticketGst)}`} />
          <Metric label="Canteen" value={rs(t.canteenTotal)} swatch={CHART.canteen} />
          <Metric label="Parking" value={rs(t.parkingTotal)} swatch={CHART.parking} />
          <Metric label="Other" value={rs(t.otherTotal)} swatch={CHART.other} />
          <Metric label="Shows" value={count(t.shows)} hint={t.waiting ? `${count(t.waiting)} waiting for approval` : undefined} />
        </div>
      )}

      {deals && <MovieBookings movieId={id} theatreId={theatreId} otherIncome={t ? round2(t.income - t.ticketTotal) : 0} />}
      {runs && <MoviePrices movie={movie} theatreId={theatreId} />}

      {summary && (
        <IncomeTable
          title="By day"
          first="Day"
          rows={[...summary.days].reverse()}
          name={(r) => dayName(r.key, movie.releaseOn)}
          empty="No shows entered for this movie here yet."
        />
      )}
    </div>
  );
}
