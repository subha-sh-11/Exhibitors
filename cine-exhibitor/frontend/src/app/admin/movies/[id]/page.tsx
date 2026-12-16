"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import IncomeTable from "@/components/IncomeTable";
import MovieForm, { STATUS_NAMES } from "@/components/MovieForm";
import { useIsAdmin } from "@/components/OfficeRole";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/components/PriceEditor";
import { card, CHART, danger, field, Metric, Notice, PageHead, primary, secondary } from "@/components/ui";
import { api, messageOf, useApi } from "@/lib/api";
import type { PriceList } from "@/lib/exhibitor/lines";
import type { MovieInfo } from "@/lib/exhibitor/movies";
import type { Summary } from "@/lib/exhibitor/shows";
import type { TheatreInfo } from "@/lib/exhibitor/theatres";
import { count, dayLabel, rs } from "@/lib/format";

/** "Premiere", then Day 1, Day 2 from the release date. */
function dayName(day: string, releaseOn: string | null) {
  if (!releaseOn) return dayLabel(day);
  const n = Math.round((Date.parse(day) - Date.parse(releaseOn)) / 86_400_000) + 1;
  return `${n < 1 ? "Premiere" : `Day ${n}`}, ${dayLabel(day)}`;
}

export default function MoviePage() {
  const { id } = useParams<{ id: string }>();
  const admin = useIsAdmin();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");
  const { data, error, setData } = useApi<{ movie: MovieInfo }>(`/api/movies/${id}`);
  const { data: summary } = useApi<Summary>(`/api/summary?movieId=${encodeURIComponent(id)}`);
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

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!movie) return <p className="text-sm text-faint">Loading…</p>;
  const t = summary?.total;

  return (
    <div className="space-y-5">
      <Link href="/admin/movies" className="text-sm font-medium text-brand-700 hover:underline">All movies</Link>
      <PageHead
        title={movie.name}
        actions={
          admin && !editing && (
            <>
              <button onClick={() => setEditing(true)} className={secondary}>Edit movie</button>
              {t?.shows === 0 && <button onClick={remove} className={danger}>Delete</button>}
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

      {t && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Income" value={rs(t.income)} />
          <Metric label="Canteen" value={rs(t.canteenTotal)} swatch={CHART.canteen} />
          <Metric label="Parking" value={rs(t.parkingTotal)} swatch={CHART.parking} />
          <Metric label="Other" value={rs(t.otherTotal)} swatch={CHART.other} />
          <Metric label="Shows" value={count(t.shows)} hint={t.waiting ? `${count(t.waiting)} waiting for approval` : undefined} />
        </div>
      )}

      {admin && <MoviePrices movie={movie} />}

      {summary && (
        <div className="grid items-start gap-5 2xl:grid-cols-2">
          <IncomeTable title="By theatre" first="Theatre" rows={summary.theatres} empty="No shows entered for this movie yet." />
          <IncomeTable
            title="By day"
            first="Day"
            rows={[...summary.days].reverse()}
            name={(r) => dayName(r.key, movie.releaseOn)}
            empty="No shows entered for this movie yet."
          />
        </div>
      )}
    </div>
  );
}

type MoviePriceData = { prices: PriceList; usual: PriceList; savedAt: number | null };

/** The movie's own rows first, then everything else the theatre sells, left empty. */
function withUsualRows({ prices, usual }: MoviePriceData): PriceDraft {
  const own = draftOf(prices);
  const rest = draftOf(usual);
  const add = (key: keyof PriceDraft) => {
    const named = new Set(own[key].map((r) => r.name.toLowerCase()));
    return [
      ...own[key],
      ...rest[key].filter((r) => !named.has(r.name.toLowerCase())).map((r) => ({ name: r.name, price: "", spaces: "" })),
    ];
  };
  return { canteen: add("canteen"), parking: add("parking"), other: add("other") };
}

function MoviePrices({ movie }: { movie: MovieInfo }) {
  const [theatre, setTheatre] = useState("");
  const { data: list } = useApi<{ theatres: TheatreInfo[] }>("/api/theatres");
  const { data, error, loading, load } = useApi<MoviePriceData>(
    `/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatre)}`
  );
  const [draft, setDraft] = useState<PriceDraft | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    setDraft(data ? withUsualRows(data) : null);
    setChanged(false);
  }, [data]);

  const usual = useMemo(() => {
    const items = (rows: { item: string; price: number | null }[]) => Object.fromEntries(rows.map((r) => [r.item.toLowerCase(), r.price]));
    return {
      canteen: items(data?.usual.canteen ?? []),
      parking: Object.fromEntries((data?.usual.parking ?? []).map((p) => [p.type.toLowerCase(), p.rate])),
      other: items(data?.usual.other ?? []),
    };
  }, [data]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatre)}`, { method: "PUT", body: bodyOf(draft, true) });
      await load();
      setMessage({ tone: "ok", text: "Saved. The next show entered for this movie starts at these prices." });
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-strong">Prices for this movie</h3>
          <p className="mt-0.5 max-w-2xl text-sm text-faint">
            Leave a price empty to use the theatre&apos;s usual one. Representatives can still change any price on a show.
          </p>
        </div>
        <label className="text-sm text-body">
          <span className="mr-2">Prices at</span>
          <select
            className={`${field} !w-auto max-w-72`}
            value={theatre}
            onChange={(e) => {
              if (changed && !confirm("Leave without saving these prices?")) return;
              setMessage(null);
              setTheatre(e.target.value);
            }}
          >
            <option value="">Every theatre</option>
            {list?.theatres.map((t) => (
              <option key={t.id} value={t.id}>{t.name}, {t.centre}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {draft && (
        <div className={loading ? "opacity-60" : ""}>
          <PriceEditor
            draft={draft}
            usual={usual}
            onChange={(d) => {
              setDraft(d);
              setChanged(true);
              setMessage(null);
            }}
          />
        </div>
      )}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <button onClick={save} disabled={busy || loading || !changed} className={primary}>{busy ? "Saving…" : "Save prices"}</button>
    </section>
  );
}
