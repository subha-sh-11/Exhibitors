"use client";

import { useState } from "react";
import type { Booking, BookingDetail } from "@/backend/bookings";
import type { DistributorRow } from "@/backend/distributors";
import type { MovieInfo } from "@/backend/movies";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { field, Label, Notice, primary, RemoveButton, secondary, Segmented } from "@/frontend/common/ui";
import type { DealKind, Terms } from "@/shared/deals";

const KINDS: [DealKind, string][] = [["share", "Share of nett"], ["rent", "Theatre rent"], ["fixed", "Fixed hire"]];
const EXPLAIN: Record<DealKind, string> = {
  share: "The distributor gets this percentage of the nett each week. The last week's share carries on for later weeks.",
  rent: "The theatre keeps its rent for the days played. The distributor gets the rest of the nett.",
  fixed: "The theatre pays one amount for the whole run, whatever it collects.",
};
const digits = (v: string) => v.replace(/[^\d.]/g, "");
const shown = (n: number | undefined) => (n ? String(n) : "");

/** Books a movie at one or more theatres, or changes one booking's dates and terms. */
export default function BookingForm({
  booking,
  movieId = "",
  distributorId = "",
  theatreId = "",
  onSaved,
  onCancel,
}: {
  booking?: Booking;
  movieId?: string;
  distributorId?: string;
  /** A theatre to start with, already ticked. */
  theatreId?: string;
  onSaved: (detail: BookingDetail | null) => void;
  onCancel: () => void;
}) {
  const { data: distributorData } = useApi<{ distributors: DistributorRow[] }>(booking ? null : "/api/distributors");
  const { data: movieData } = useApi<{ movies: MovieInfo[] }>(booking ? null : "/api/movies");
  const { data: theatreData } = useApi<{ theatres: TheatreInfo[] }>(booking ? null : "/api/theatres");
  const terms = booking?.terms;
  const [form, setForm] = useState({
    distributorId,
    movieId,
    startsOn: booking?.startsOn ?? "",
    endsOn: booking?.endsOn ?? "",
    kind: terms?.kind ?? ("share" as DealKind),
    weekShares: terms?.weekShares.length ? terms.weekShares.map(String) : [""],
    guarantee: shown(terms?.guarantee),
    rent: shown(terms?.rent),
    rentPer: terms?.rentPer ?? ("week" as Terms["rentPer"]),
    fixed: shown(terms?.fixed),
    gstRate: terms ? String(terms.gstRate) : "18",
    note: booking?.note ?? "",
  });
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(theatreId ? [theatreId] : []));
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const distributors = distributorData?.distributors.filter((d) => d.active) ?? [];
  const movies = movieData?.movies.filter((m) => m.status !== "finished" || m.id === form.movieId) ?? [];
  const movie = movies.find((m) => m.id === form.movieId);
  const theatres = theatreData?.theatres ?? [];
  const found = theatres.filter((t) => `${t.name} ${t.centre} ${t.district} ${t.region}`.toLowerCase().includes(search.trim().toLowerCase()));
  const startsOn = form.startsOn || (booking ? "" : (movie?.releaseOn ?? ""));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    const body = {
      startsOn,
      endsOn: form.endsOn || null,
      note: form.note,
      terms: {
        kind: form.kind,
        weekShares: form.weekShares,
        guarantee: form.guarantee,
        rent: form.rent,
        rentPer: form.rentPer,
        fixed: form.fixed,
        gstRate: form.gstRate,
      },
    };
    try {
      if (booking) {
        onSaved(await api<BookingDetail>(`/api/bookings/${booking.id}`, { method: "PATCH", body }));
      } else {
        await api("/api/bookings", {
          method: "POST",
          body: { ...body, distributorId: form.distributorId, movieId: form.movieId, theatreIds: [...chosen] },
        });
        onSaved(null);
      }
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      {!booking && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Distributor">
            <select className={field} value={form.distributorId} required onChange={(e) => set({ distributorId: e.target.value })}>
              <option value="">{distributorData && !distributors.length ? "Add a distributor first" : "Choose"}</option>
              {distributors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Label>
          <Label text="Movie">
            <select className={field} value={form.movieId} required onChange={(e) => set({ movieId: e.target.value })}>
              <option value="">{movieData && !movies.length ? "Add a movie first" : "Choose"}</option>
              {movies.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Label>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="First day (count a premiere)">
          <input type="date" className={field} value={startsOn} required onChange={(e) => set({ startsOn: e.target.value })} />
        </Label>
        <Label text="Last day (leave empty while it's running)">
          <input type="date" className={field} value={form.endsOn} min={startsOn || undefined} onChange={(e) => set({ endsOn: e.target.value })} />
        </Label>
      </div>

      {!booking && (
        <div>
          <p className="mb-1 text-xs font-medium text-faint">Theatres ({chosen.size} chosen, all on the terms below)</p>
          {theatreData && !theatres.length ? (
            <p className="text-sm text-faint">No theatres yet. Add them under Theatres first.</p>
          ) : (
            <div className="max-w-xl rounded-md border border-line">
              {theatres.length > 8 && (
                <input
                  aria-label="Search theatres"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search theatres"
                  className="w-full border-b border-line bg-transparent px-3 py-2 text-sm text-body outline-none"
                />
              )}
              <div className="max-h-56 overflow-y-auto p-1">
                {found.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={chosen.has(t.id)}
                      onChange={() =>
                        setChosen((now) => {
                          const next = new Set(now);
                          if (!next.delete(t.id)) next.add(t.id);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate text-strong">
                      {t.name} <span className="text-faint">{t.centre}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <p className="mt-1.5 max-w-xl text-sm text-faint">
            Once a movie has a booking, managers can enter its shows only at booked theatres, on booked days.
          </p>
        </div>
      )}

      <div className="space-y-3">
        <Segmented
          value={form.kind}
          options={KINDS}
          // With theatre rent it's usually the theatre that bills, so no GST is assumed on the hire.
          onChange={(kind) => set({ kind, gstRate: kind === "rent" ? "0" : form.kind === "rent" ? "18" : form.gstRate })}
        />
        <p className="max-w-2xl text-sm text-faint">{EXPLAIN[form.kind]}</p>

        {form.kind === "share" && (
          <div className="flex flex-wrap items-end gap-2">
            {form.weekShares.map((s, i) => (
              <div key={i} className="flex items-end">
                <Label text={`Week ${i + 1} %`}>
                  <input
                    className={`${field} !w-20 text-right`}
                    inputMode="decimal"
                    value={s}
                    required
                    onChange={(e) => set({ weekShares: form.weekShares.map((x, j) => (j === i ? digits(e.target.value) : x)) })}
                  />
                </Label>
                {i > 0 && i === form.weekShares.length - 1 && (
                  <span className="pb-1">
                    <RemoveButton label={`Remove week ${i + 1}`} onClick={() => set({ weekShares: form.weekShares.slice(0, -1) })} />
                  </span>
                )}
              </div>
            ))}
            <button type="button" onClick={() => set({ weekShares: [...form.weekShares, ""] })} className={secondary}>Add week</button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {form.kind === "share" && (
            <Label text="Minimum guarantee ₹ (optional)">
              <input className={`${field} text-right`} inputMode="decimal" value={form.guarantee} onChange={(e) => set({ guarantee: digits(e.target.value) })} />
            </Label>
          )}
          {form.kind === "rent" && (
            <>
              <Label text="Theatre rent ₹">
                <input className={`${field} text-right`} inputMode="decimal" value={form.rent} required onChange={(e) => set({ rent: digits(e.target.value) })} />
              </Label>
              <Label text="Rent is for">
                <select className={field} value={form.rentPer} onChange={(e) => set({ rentPer: e.target.value as Terms["rentPer"] })}>
                  <option value="week">A week</option>
                  <option value="day">A day</option>
                </select>
              </Label>
            </>
          )}
          {form.kind === "fixed" && (
            <Label text="Fixed hire ₹">
              <input className={`${field} text-right`} inputMode="decimal" value={form.fixed} required onChange={(e) => set({ fixed: digits(e.target.value) })} />
            </Label>
          )}
          <Label text="GST on film hire %">
            <input className={`${field} text-right`} inputMode="decimal" value={form.gstRate} onChange={(e) => set({ gstRate: digits(e.target.value) })} />
          </Label>
        </div>
      </div>

      <Label text="Note (optional)">
        <input className={field} value={form.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} />
      </Label>

      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || (!booking && !chosen.size)} className={primary}>
          {busy ? "Saving…" : booking ? "Save booking" : chosen.size > 1 ? `Book at ${chosen.size} theatres` : "Add booking"}
        </button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
