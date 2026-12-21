"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MovieWithIncome } from "@/backend/movies";
import { useApi } from "@/frontend/common/api";
import { count, dayLabel, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, field, Notice, openLink, openRow, PageHead, primary, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import MovieForm, { STATUS_NAMES } from "@/frontend/movies/MovieForm";

export default function MoviesPage() {
  const runs = useCan("run");
  const router = useRouter();
  /** "new", or the id of the movie being edited. */
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const { data, error, loading, load } = useApi<{ movies: MovieWithIncome[] }>("/api/movies", 30_000);
  const all = data?.movies ?? [];
  const editing = all.find((m) => m.id === open);
  const movies = all.filter((m) => `${m.name} ${m.language}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <PageHead
        title="Movies"
        actions={runs && open !== "new" && <button onClick={() => setOpen("new")} className={primary}>Add movie</button>}
      >
        Each movie has its own ticket, canteen, parking and other prices. Representatives see a movie in the app from its release date.
      </PageHead>
      {open === "new" && (
        <div className={`${card} p-4`}>
          {/* The next thing a new movie needs is its prices. */}
          <MovieForm onSaved={(m) => router.push(`/admin/movies/${m.id}`)} onCancel={() => setOpen(null)} />
        </div>
      )}
      {editing && (
        <div className={`${card} p-4`}>
          <MovieForm
            key={editing.id}
            movie={editing}
            onSaved={() => {
              setOpen(null);
              load();
            }}
            onCancel={() => setOpen(null)}
          />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {all.length > 8 && (
        <input aria-label="Search movies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search movies" className={`${field} max-w-xs`} />
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[740px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Movie</th>
              <th className={th}>Release</th>
              <th className={thRight}>Shows</th>
              <th className={thRight}>Tickets</th>
              <th className={thRight}>Canteen</th>
              <th className={thRight}>Parking</th>
              <th className={thRight}>Other</th>
              <th className={thRight}>Collected</th>
              {runs && <th className={th} aria-label="Edit" />}
            </tr>
          </thead>
          <tbody>
            {movies.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-faint">
                  {loading ? "Loading…" : search ? "No movie matches that search." : runs ? "No movies yet. Add the first one." : "No movies yet."}
                </td>
              </tr>
            )}
            {movies.map((m) => (
              <tr key={m.id} className={openRow}>
                <td className={td}>
                  <Link href={`/admin/movies/${m.id}`} className={openLink}>{m.name}</Link>
                  <div className="text-xs text-faint">{m.language}</div>
                </td>
                <td className={td}>
                  <span className="whitespace-nowrap">{m.releaseOn ? dayLabel(m.releaseOn) : "Not set"}</span>
                  <div className="text-xs text-faint">{STATUS_NAMES[m.status]}</div>
                </td>
                <td className={tdRight}>{count(m.shows)}</td>
                <td className={tdRight}>{rs(m.ticketTotal)}</td>
                <td className={tdRight}>{rs(m.canteenTotal)}</td>
                <td className={tdRight}>{rs(m.parkingTotal)}</td>
                <td className={tdRight}>{rs(m.otherTotal)}</td>
                <td className={`${tdRight} font-semibold text-strong`}>{rs(m.income)}</td>
                {runs && (
                  <td className="py-2 pr-4 text-right">
                    <button aria-label={`Edit ${m.name}`} onClick={() => setOpen(m.id)} className={`relative z-10 !px-2.5 !py-1.5 ${secondary}`}>Edit</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
