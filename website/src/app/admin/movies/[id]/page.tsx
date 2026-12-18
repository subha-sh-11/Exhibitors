"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Booking } from "@/backend/bookings";
import type { MovieInfo } from "@/backend/movies";
import type { Summary } from "@/backend/shows/office";
import type { TheatreInfo } from "@/backend/theatres";
import BookingTable from "@/frontend/bookings/BookingTable";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { count, dayLabel, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { card, CHART, danger, field, Metric, Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import IncomeTable from "@/frontend/dashboard/IncomeTable";
import MovieForm, { STATUS_NAMES } from "@/frontend/movies/MovieForm";
import type { PriceList } from "@/shared/lines";
import { round2 } from "@/shared/money";

/** "Premiere", then Day 1, Day 2 from the release date. */
function dayName(day: string, releaseOn: string | null) {
  if (!releaseOn) return dayLabel(day);
  const n = Math.round((Date.parse(day) - Date.parse(releaseOn)) / 86_400_000) + 1;
  return `${n < 1 ? "Premiere" : `Day ${n}`}, ${dayLabel(day)}`;
}

export default function MoviePage() {
  const { id } = useParams<{ id: string }>();
  const runs = useCan("run");
  const deals = useCan("run", "money");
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
          runs && !editing && (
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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Metric label="Collected" value={rs(t.income)} />
          <Metric label="Tickets" value={rs(t.ticketTotal)} swatch={CHART.tickets} hint={`GST ${rs(t.ticketGst)}`} />
          <Metric label="Canteen" value={rs(t.canteenTotal)} swatch={CHART.canteen} />
          <Metric label="Parking" value={rs(t.parkingTotal)} swatch={CHART.parking} />
          <Metric label="Other" value={rs(t.otherTotal)} swatch={CHART.other} />
          <Metric label="Shows" value={count(t.shows)} hint={t.waiting ? `${count(t.waiting)} waiting for approval` : undefined} />
        </div>
      )}

      {deals && <MovieBookings movieId={id} otherIncome={t ? round2(t.income - t.ticketTotal) : 0} />}
      {runs && <MoviePrices movie={movie} />}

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

/** Who supplied the movie, where it's booked, and what the theatres kept from it. */
function MovieBookings({ movieId, otherIncome }: { movieId: string; otherIncome: number }) {
  const runs = useCan("run");
  const { data, error } = useApi<{ bookings: Booking[] }>(`/api/bookings?movieId=${encodeURIComponent(movieId)}`);
  const bookings = data?.bookings ?? [];
  const nett = round2(bookings.reduce((n, b) => n + b.working.nett, 0));
  const hire = round2(bookings.reduce((n, b) => n + b.working.hire, 0));
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-strong">Distributor and bookings</h3>
          <p className="mt-0.5 max-w-2xl text-sm text-faint">
            {data && !bookings.length
              ? "Not booked from a distributor yet, so every representative can enter its shows."
              : "Representatives can enter this movie only at these theatres, on these dates."}
          </p>
        </div>
        {runs && <Link href={`/admin/bookings?movie=${encodeURIComponent(movieId)}`} className={secondary}>Add booking</Link>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {bookings.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Ticket nett" value={rs(nett)} />
            <Metric label="Film hire" value={rs(hire)} hint="Before GST" />
            <Metric label="Canteen, parking, other" value={rs(otherIncome)} />
            <Metric label="Theatres kept in all" value={rs(round2(nett - hire + otherIncome))} hint="Nett less film hire, plus other income" />
          </div>
          <BookingTable bookings={bookings} hide="movie" empty="" />
        </>
      )}
    </section>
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
  return { tickets: add("tickets"), canteen: add("canteen"), parking: add("parking"), other: add("other") };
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
      tickets: items(data?.usual.tickets ?? []),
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
