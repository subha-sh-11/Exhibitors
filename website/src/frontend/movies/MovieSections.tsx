"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Booking } from "@/backend/bookings";
import type { MovieInfo } from "@/backend/movies";
import BookingTable from "@/frontend/bookings/BookingTable";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { Metric, Notice, primary, secondary } from "@/frontend/common/ui";
import type { PriceList } from "@/shared/lines";
import { round2 } from "@/shared/money";

// The parts of a movie at one theatre: who supplied it and on what terms, and its prices there.

/** Who supplied the movie for this theatre, and what the theatre kept from it. */
export function MovieBookings({ movieId, theatreId, otherIncome }: { movieId: string; theatreId: string; otherIncome: number }) {
  const runs = useCan("run");
  const { data, error } = useApi<{ bookings: Booking[] }>(`/api/bookings?movieId=${encodeURIComponent(movieId)}`);
  const all = data?.bookings ?? [];
  const bookings = all.filter((b) => b.theatreId === theatreId);
  const nett = round2(bookings.reduce((n, b) => n + b.working.nett, 0));
  const hire = round2(bookings.reduce((n, b) => n + b.working.hire, 0));
  const note = !data
    ? ""
    : bookings.length
      ? "Its shows can be entered here only on these dates."
      : all.length
        ? "Booked at other theatres but not this one, so its shows can't be entered here."
        : "Not booked from a distributor yet, so its shows can be entered here.";
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-strong">Distributor and bookings</h3>
          <p className="mt-0.5 max-w-2xl text-sm text-faint">{note}</p>
        </div>
        {runs && (
          <Link href={`/admin/bookings?movie=${encodeURIComponent(movieId)}&theatre=${encodeURIComponent(theatreId)}`} className={secondary}>
            Add booking
          </Link>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {bookings.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Ticket nett" value={rs(nett)} />
            <Metric label="Film hire" value={rs(hire)} hint="Before GST" />
            <Metric label="Canteen, parking, other" value={rs(otherIncome)} />
            <Metric label="Theatre kept" value={rs(round2(nett - hire + otherIncome))} hint="Nett less film hire, plus other income" />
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

/** The movie's prices at one theatre, or at every theatre when theatreId is empty. */
export function MoviePrices({ movie, theatreId, title = "Prices for this movie" }: { movie: MovieInfo; theatreId: string; title?: string }) {
  const { data, error, loading, load } = useApi<MoviePriceData>(`/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatreId)}`);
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
      await api(`/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatreId)}`, { method: "PUT", body: bodyOf(draft, true) });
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
      <div>
        <h3 className="text-base font-semibold text-strong">{title}</h3>
        <p className="mt-0.5 max-w-2xl text-sm text-faint">
          {theatreId
            ? "Leave a price empty to use the movie's price for every theatre, or else this theatre's usual one. Representatives can still change any price on a show."
            : "These apply at every theatre that has no prices of its own for this movie. Leave a price empty to use each theatre's usual one."}
        </p>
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
