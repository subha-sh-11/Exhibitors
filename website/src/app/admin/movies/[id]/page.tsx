"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { use, useState } from "react";
import type { MovieInfo } from "@/backend/movies";
import type { Summary } from "@/backend/shows/office";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { dayLabel } from "@/frontend/common/format";
import { card, danger, Notice, PageHead, secondary } from "@/frontend/common/ui";
import MovieForm, { STATUS_NAMES } from "@/frontend/movies/MovieForm";
import MovieReport from "@/frontend/movies/MovieReport";
import { MoviePrices, MovieSharing } from "@/frontend/movies/MovieSections";

/** A movie: its daily report, one row per theatre. A theatre opens to the movie's collections and prices there. ?date= opens a day. */
export default function MoviePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { id } = useParams<{ id: string }>();
  const asked = use(searchParams);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [problem, setProblem] = useState("");
  const [date, setDate] = useState<string | null>(asked.date ?? null);
  const { data, error, setData } = useApi<{ movie: MovieInfo }>(`/api/movies/${id}`);
  const { data: summary } = useApi<Summary>(`/api/summary?movieId=${encodeURIComponent(id)}`, 30_000);
  const movie = data?.movie;

  async function remove() {
    if (!movie || !confirm(`Delete ${movie.name} and its prices?`)) return;
    try {
      await api(`/api/movies/${id}`, { method: "DELETE" });
      router.push("/admin/movies");
    } catch (e) {
      setProblem(messageOf(e));
    }
  }
  // The day stays in the address, so coming back from a theatre opens the same day.
  const pickDay = (day: string) => {
    setDate(day);
    router.replace(`/admin/movies/${encodeURIComponent(id)}?date=${day}`, { scroll: false });
  };

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!movie) return <p className="text-sm text-faint">Loading…</p>;

  return (
    <div className="space-y-5">
      <Link href="/admin/movies" className="text-sm font-medium text-brand-700 hover:underline">All movies</Link>
      <PageHead
        title={movie.name}
        actions={
          !editing && (
            <>
              <button onClick={() => setPricing((p) => !p)} aria-expanded={pricing} className={secondary}>
                {pricing ? "Hide ticket prices" : "Ticket prices"}
              </button>
              <button onClick={() => setSharing((s) => !s)} aria-expanded={sharing} className={secondary}>
                {sharing ? "Hide distributors" : "Distributors and sharing"}
              </button>
              <button onClick={() => setEditing(true)} className={secondary}>Edit movie</button>
              {summary?.total.shows === 0 && <button onClick={remove} className={danger}>Delete</button>}
            </>
          )
        }
      >
        {[movie.language, movie.releaseOn ? `releases ${dayLabel(movie.releaseOn)}` : "no release date", STATUS_NAMES[movie.status].toLowerCase()]
          .filter(Boolean)
          .join(", ")}
      </PageHead>
      {problem && <Notice tone="error">{problem}</Notice>}
      {editing && (
        <div className={`${card} p-4`}>
          <MovieForm
            movie={movie}
            onCancel={() => setEditing(false)}
            onSaved={(m) => {
              setData({ movie: m });
              setEditing(false);
            }}
          />
        </div>
      )}
      {pricing && (
        <div className={`${card} p-5`}>
          <MoviePrices movie={movie} theatreId="" title="Ticket prices at every theatre" />
        </div>
      )}
      {sharing && (
        <div className={`${card} p-5`}>
          <MovieSharing movie={movie} onMovie={(m) => setData({ movie: m })} />
        </div>
      )}

      <MovieReport movieId={id} date={date} onDate={pickDay} />
    </div>
  );
}
