"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MovieForm, { STATUS_NAMES } from "@/components/MovieForm";
import { useIsAdmin } from "@/components/OfficeRole";
import { card, field, Notice, PageHead, primary, td, tdRight, th, thRight } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { MovieWithIncome } from "@/lib/exhibitor/movies";
import { count, dayLabel, rs } from "@/lib/format";

export default function MoviesPage() {
  const admin = useIsAdmin();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const { data, error, loading } = useApi<{ movies: MovieWithIncome[] }>("/api/movies");
  const all = data?.movies ?? [];
  const movies = all.filter((m) => `${m.name} ${m.language}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <PageHead
        title="Movies"
        actions={admin && !adding && <button onClick={() => setAdding(true)} className={primary}>Add movie</button>}
      >
        Each movie has its own canteen, parking and other prices. Representatives see a movie in the app from its release date.
      </PageHead>
      {adding && (
        <div className={`${card} p-4`}>
          {/* The next thing a new movie needs is its prices. */}
          <MovieForm onSaved={(m) => router.push(`/admin/movies/${m.id}`)} onCancel={() => setAdding(false)} />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {all.length > 8 && (
        <input aria-label="Search movies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search movies" className={`${field} max-w-xs`} />
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[760px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Movie</th>
              <th className={th}>Release</th>
              <th className={th}>Status</th>
              <th className={thRight}>Shows</th>
              <th className={thRight}>Canteen</th>
              <th className={thRight}>Parking</th>
              <th className={thRight}>Other</th>
              <th className={thRight}>Income</th>
            </tr>
          </thead>
          <tbody>
            {movies.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-faint">
                  {loading ? "Loading…" : search ? "No movie matches that search." : admin ? "No movies yet. Add the first one." : "No movies yet."}
                </td>
              </tr>
            )}
            {movies.map((m) => (
              <tr key={m.id} className="border-b border-line last:border-0 hover:bg-muted">
                <td className={td}>
                  <Link href={`/admin/movies/${m.id}`} className="font-medium text-strong hover:text-brand-700 hover:underline">{m.name}</Link>
                  <div className="text-xs text-faint">{m.language}</div>
                </td>
                <td className={td}>{m.releaseOn ? dayLabel(m.releaseOn) : "Not set"}</td>
                <td className={td}>{STATUS_NAMES[m.status]}</td>
                <td className={tdRight}>{count(m.shows)}</td>
                <td className={tdRight}>{rs(m.canteenTotal)}</td>
                <td className={tdRight}>{rs(m.parkingTotal)}</td>
                <td className={tdRight}>{rs(m.otherTotal)}</td>
                <td className={`${tdRight} font-semibold text-strong`}>{rs(m.income)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
