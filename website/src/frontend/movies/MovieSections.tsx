"use client";

import { useEffect, useMemo, useState } from "react";
import type { MovieInfo } from "@/backend/movies";
import { api, messageOf, useApi } from "@/frontend/common/api";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { Notice, primary } from "@/frontend/common/ui";
import type { PriceList } from "@/shared/lines";

// A movie's ticket prices, at one theatre or at all of them.

type MoviePriceData = { prices: PriceList; usual: PriceList; savedAt: number | null };

/** The movie's own classes first, then the theatre's others, left empty. */
function withUsualRows({ prices, usual }: MoviePriceData): PriceDraft {
  const own = draftOf(prices);
  const named = new Set(own.map((r) => r.name.toLowerCase()));
  return [...own, ...usual.tickets.filter((t) => !named.has(t.item.toLowerCase())).map((t) => ({ name: t.item, price: "" }))];
}

/** The movie's ticket prices at one theatre, or at every theatre when theatreId is empty. */
export function MoviePrices({ movie, theatreId, title = "Ticket prices for this movie" }: { movie: MovieInfo; theatreId: string; title?: string }) {
  const { data, error, loading, load } = useApi<MoviePriceData>(`/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatreId)}`);
  const [draft, setDraft] = useState<PriceDraft | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    setDraft(data ? withUsualRows(data) : null);
    setChanged(false);
  }, [data]);

  const usual = useMemo(() => Object.fromEntries((data?.usual.tickets ?? []).map((t) => [t.item.toLowerCase(), t.price])), [data]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/movies/${movie.id}/prices?theatreId=${encodeURIComponent(theatreId)}`, { method: "PUT", body: bodyOf(draft, true) });
      await load();
      setMessage({ tone: "ok", text: "Saved. The next show entered for this movie is charged at these prices." });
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
            ? "Leave a price empty to use the movie's price for every theatre, or else this theatre's usual one. Managers can't change a price in the app."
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
