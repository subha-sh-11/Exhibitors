"use client";

import { useEffect, useMemo, useState } from "react";
import type { MovieInfo } from "@/backend/movies";
import { api, messageOf, useApi } from "@/frontend/common/api";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { downloadFile } from "@/frontend/common/download";
import { field, Notice, primary, RemoveButton, secondary } from "@/frontend/common/ui";
import type { PriceList } from "@/shared/lines";

// A movie's ticket prices, at one theatre or at all of them, and who distributes it.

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

// ---- Who distributes the movie, and what the sharing rules ask about it ----

type Sharing = { regions: Record<string, string>; theatres: { theatreId: string; distributorId: string }[] };
type Picks = { distributors: { id: string; name: string }[]; theatres: { id: string; name: string; centre: string }[] };

/**
 * The movie's distributor in each area, the theatres where it differs, and the ticks the rules on the
 * Terms page look at. The daily report and the settlement read these.
 */
export function MovieSharing({ movie, onMovie }: { movie: MovieInfo; onMovie: (m: MovieInfo) => void }) {
  const { data, error } = useApi<Sharing>(`/api/movies/${movie.id}/distributors`);
  const { data: picks } = useApi<Picks>("/api/terms");
  const [draft, setDraft] = useState<Sharing | null>(null);
  const [ticks, setTicks] = useState({ isRerelease: movie.isRerelease, isDubbed: movie.isDubbed, nationalFrom: movie.nationalFrom ?? "" });
  const [range, setRange] = useState({ from: "", to: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => setDraft(data), [data]);
  const change = (patch: Partial<Sharing>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setMessage(null);
  };

  async function save() {
    if (!draft) return;
    setBusy(true);
    setMessage(null);
    try {
      const theatres = draft.theatres.filter((t) => t.theatreId || t.distributorId);
      setDraft(await api<Sharing>(`/api/movies/${movie.id}/distributors`, { method: "PUT", body: { ...draft, theatres } }));
      const saved = await api<{ movie: MovieInfo }>(`/api/movies/${movie.id}`, { method: "PATCH", body: { ...ticks, nationalFrom: ticks.nationalFrom || null } });
      onMovie(saved.movie);
      setMessage({ tone: "ok", text: "Saved. The daily report and the settlement use these from now on." });
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    setBusy(true);
    setMessage(null);
    try {
      const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString();
      await downloadFile(`/api/movies/${movie.id}/settlement?${query}`, `Settlement ${movie.name}.xlsx`);
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!draft || !picks) return <p className="text-sm text-faint">Loading…</p>;
  const distributorPicker = (value: string, onChange: (id: string) => void, label: string) => (
    <select className={field} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Not set</option>
      {picks.distributors.map((d) => (
        <option key={d.id} value={d.id}>{d.name}</option>
      ))}
    </select>
  );

  return (
    <section className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-strong">Distributor in each area</h3>
        <p className="mt-0.5 max-w-2xl text-sm text-faint">
          Every theatre takes the distributor of the area it&rsquo;s in. The share of each show then follows the rules on the Terms page.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.keys(draft.regions).map((region) => (
            <label key={region} className="block">
              <span className="mb-1 block text-xs font-medium text-faint">{region}</span>
              {distributorPicker(draft.regions[region], (id) => change({ regions: { ...draft.regions, [region]: id } }), `Distributor in ${region}`)}
            </label>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-strong">A different distributor at one theatre</h4>
        <div className="mt-2 max-w-2xl space-y-2">
          {draft.theatres.map((t, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_28px] gap-2">
              <select
                className={field}
                aria-label="Theatre"
                value={t.theatreId}
                onChange={(e) => change({ theatres: draft.theatres.map((x, j) => (j === i ? { ...x, theatreId: e.target.value } : x)) })}
              >
                <option value="">Choose a theatre</option>
                {picks.theatres.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}, {p.centre}</option>
                ))}
              </select>
              {distributorPicker(t.distributorId, (id) => change({ theatres: draft.theatres.map((x, j) => (j === i ? { ...x, distributorId: id } : x)) }), "Its distributor")}
              <RemoveButton label="Remove this theatre" onClick={() => change({ theatres: draft.theatres.filter((_, j) => j !== i) })} />
            </div>
          ))}
          <button type="button" onClick={() => change({ theatres: [...draft.theatres, { theatreId: "", distributorId: "" }] })} className={secondary}>+ Add a theatre</button>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-strong">About this movie</h4>
        <p className="mt-0.5 text-sm text-faint">Some terms are different for these.</p>
        <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
            <input type="checkbox" className="accent-brand-600" checked={ticks.isRerelease} onChange={(e) => setTicks((t) => ({ ...t, isRerelease: e.target.checked }))} />
            A re-release
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
            <input type="checkbox" className="accent-brand-600" checked={ticks.isDubbed} onChange={(e) => setTicks((t) => ({ ...t, isDubbed: e.target.checked }))} />
            A dubbed movie
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-faint">India collection passed the mark on (leave empty until it does)</span>
            <input type="date" className={`${field} w-44`} value={ticks.nationalFrom} onChange={(e) => setTicks((t) => ({ ...t, nationalFrom: e.target.value }))} />
          </label>
        </div>
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <button onClick={save} disabled={busy} className={primary}>{busy ? "Saving…" : "Save"}</button>

      <div className="border-t border-line pt-4">
        <h3 className="text-base font-semibold text-strong">Distributor settlement</h3>
        <p className="mt-0.5 max-w-2xl text-sm text-faint">
          An Excel of what each distributor is owed for this movie: by area, week or block of shows, and theatre. Leave the days empty for the whole run.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-faint">From</span>
            <input type="date" className={`${field} w-44`} value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-faint">To</span>
            <input type="date" className={`${field} w-44`} value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </label>
          <button onClick={download} disabled={busy} className={secondary}>Download settlement</button>
        </div>
      </div>
    </section>
  );
}
