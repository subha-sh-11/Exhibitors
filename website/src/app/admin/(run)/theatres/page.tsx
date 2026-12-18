"use client";

import { useEffect, useState } from "react";
import type { Rep } from "@/backend/reps";
import type { Setup, TheatreInfo, Timing } from "@/backend/theatres";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { count } from "@/frontend/common/format";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { card, field, Label, Notice, PageHead, primary, RemoveButton, secondary } from "@/frontend/common/ui";

const seatsOf = (t: TheatreInfo) => t.screens.reduce((n, s) => n + s.seats, 0);

export default function TheatresPage() {
  const { data, error, load } = useApi<{ theatres: TheatreInfo[] }>("/api/theatres");
  const { data: repData, load: loadReps } = useApi<{ reps: Rep[] }>("/api/reps");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | "new" | null>(null);

  const all = data?.theatres ?? [];
  const reps = repData?.reps ?? [];
  const repOf = (id: string) => reps.find((r) => r.theatreIds.includes(id));
  const found = all.filter((t) => `${t.name} ${t.centre} ${t.district}`.toLowerCase().includes(search.trim().toLowerCase()));
  const theatre = all.find((t) => t.id === open);

  return (
    <div className="space-y-5">
      <PageHead
        title="Theatres"
        actions={<button onClick={() => setOpen("new")} className={primary}>Add theatre</button>}
      >
        Each theatre&apos;s representative, usual prices and show timings. A movie&apos;s own prices are set on the movie.
      </PageHead>
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className={`${card} overflow-hidden`}>
          <div className="border-b border-line p-3">
            <input aria-label="Search theatres" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search theatres" className={field} />
          </div>
          <ul className="max-h-[calc(100vh-230px)] overflow-y-auto">
            {found.length === 0 && (
              <li className="px-4 py-6 text-sm text-faint">{!data ? "Loading…" : search ? "No theatre matches." : "No theatres yet. Add the first one."}</li>
            )}
            {found.map((t) => {
              const rep = repOf(t.id);
              return (
                <li key={t.id} className="border-b border-line last:border-0">
                  <button
                    onClick={() => setOpen(t.id)}
                    aria-current={open === t.id}
                    className={`w-full px-4 py-2.5 text-left ${open === t.id ? "bg-chip" : "hover:bg-muted"}`}
                  >
                    <span className="block truncate text-sm font-medium text-strong">{t.name}</span>
                    <span className="block truncate text-xs text-faint">{[t.centre, t.district].filter(Boolean).join(", ")}</span>
                    <span className={`block truncate text-xs ${rep ? "text-faint" : "text-amber-700 dark:text-amber-300"}`}>
                      {repData ? (rep ? rep.name : "No representative") : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {open === "new" ? (
          <div className={`${card} p-5`}>
            <h3 className="mb-4 text-base font-semibold text-strong">New theatre</h3>
            <TheatreForm
              onCancel={() => setOpen(null)}
              onSaved={async (t) => {
                await load();
                setOpen(t.id);
              }}
            />
          </div>
        ) : theatre ? (
          <Detail key={theatre.id} theatre={theatre} reps={reps} rep={repOf(theatre.id)} onTheatre={load} onReps={loadReps} />
        ) : (
          all.length > 0 && <p className="pt-3 text-sm text-faint">Choose a theatre to see its prices and timings.</p>
        )}
      </div>
    </div>
  );
}

type DraftScreen = { id: string; name: string; seats: string };

function TheatreForm({ theatre, onSaved, onCancel }: { theatre?: TheatreInfo; onSaved: (t: TheatreInfo) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    name: theatre?.name ?? "",
    centre: theatre?.centre ?? "",
    district: theatre?.district ?? "",
    type: theatre?.type ?? "single",
  });
  const [screens, setScreens] = useState<DraftScreen[]>(
    theatre?.screens.map((s) => ({ id: s.id, name: s.name, seats: s.seats ? String(s.seats) : "" })) ?? [{ id: "", name: "Screen 1", seats: "" }]
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const editScreen = (i: number, patch: Partial<DraftScreen>) => setScreens((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const d = await api<{ theatre: TheatreInfo }>(theatre ? `/api/theatres/${theatre.id}` : "/api/theatres", {
        method: theatre ? "PATCH" : "POST",
        body: { ...form, screens },
      });
      onSaved(d.theatre);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="Theatre name">
          <input className={field} value={form.name} maxLength={120} required autoFocus onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Kind">
          <select className={field} value={form.type} onChange={(e) => set({ type: e.target.value as TheatreInfo["type"] })}>
            <option value="single">Single screen</option>
            <option value="multiplex">Multiplex</option>
          </select>
        </Label>
        <Label text="Place">
          <input className={field} value={form.centre} maxLength={80} required onChange={(e) => set({ centre: e.target.value })} />
        </Label>
        <Label text="District">
          <input className={field} value={form.district} maxLength={80} onChange={(e) => set({ district: e.target.value })} />
        </Label>
      </div>
      <div className="max-w-md space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_96px_28px] gap-2 text-xs font-medium text-faint">
          <span>Screen</span>
          <span>Seats</span>
        </div>
        {screens.map((s, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_96px_28px] items-center gap-2">
            <input aria-label={`Screen ${i + 1} name`} className={field} value={s.name} maxLength={60} onChange={(e) => editScreen(i, { name: e.target.value })} />
            <input
              aria-label={`Screen ${i + 1} seats`}
              className={`${field} text-right`}
              inputMode="numeric"
              value={s.seats}
              onChange={(e) => editScreen(i, { seats: e.target.value.replace(/\D/g, "") })}
            />
            {screens.length > 1 && <RemoveButton label={`Remove ${s.name || `screen ${i + 1}`}`} onClick={() => setScreens((all) => all.filter((_, j) => j !== i))} />}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setScreens((all) => [...all, { id: "", name: `Screen ${all.length + 1}`, seats: "" }])}
          className="text-sm font-medium text-brand-700 hover:underline"
        >
          Add screen
        </button>
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : theatre ? "Save theatre" : "Add theatre"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}

function Detail({
  theatre,
  reps,
  rep,
  onTheatre,
  onReps,
}: {
  theatre: TheatreInfo;
  reps: Rep[];
  rep: Rep | undefined;
  onTheatre: () => Promise<unknown>;
  onReps: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");

  async function assign(repId: string) {
    setProblem("");
    try {
      await api(`/api/theatres/${theatre.id}/rep`, { method: "PUT", body: { repId } });
      await onReps();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  return (
    <div className="space-y-5">
      <div className={`${card} p-5`}>
        {editing ? (
          <TheatreForm
            theatre={theatre}
            onCancel={() => setEditing(false)}
            onSaved={async () => {
              await onTheatre();
              setEditing(false);
            }}
          />
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-strong">{theatre.name}</h3>
              <p className="mt-0.5 text-sm text-faint">
                {[theatre.centre, theatre.district].filter(Boolean).join(", ")}. {theatre.type === "multiplex" ? "Multiplex" : "Single screen"},{" "}
                {theatre.screens.length} {theatre.screens.length === 1 ? "screen" : "screens"}
                {seatsOf(theatre) ? `, ${count(seatsOf(theatre))} seats` : ""}
              </p>
              <button onClick={() => setEditing(true)} className="mt-2 text-sm font-medium text-brand-700 hover:underline">Edit theatre</button>
            </div>
            <div className="w-56">
              <Label text="Representative">
                <select className={field} value={rep?.id ?? ""} onChange={(e) => assign(e.target.value)}>
                  <option value="">Nobody</option>
                  {reps.filter((r) => r.active || r.id === rep?.id).map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </Label>
              {reps.length === 0 && <p className="mt-1 text-xs text-faint">Add representatives under Team first.</p>}
            </div>
          </div>
        )}
        {problem && <div className="mt-3"><Notice tone="error">{problem}</Notice></div>}
      </div>
      <SetupForm theatreId={theatre.id} />
    </div>
  );
}

function SetupForm({ theatreId }: { theatreId: string }) {
  const path = `/api/theatres/${theatreId}/setup`;
  const { data, setData, error } = useApi<Setup>(path);
  const [draft, setDraft] = useState<PriceDraft | null>(null);
  const [timings, setTimings] = useState<Timing[]>([]);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setDraft(draftOf(data.prices));
    setTimings(data.timings);
    setChanged(false);
  }, [data]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data || !draft) return <p className="text-sm text-faint">Loading…</p>;

  const touch = () => {
    setChanged(true);
    setMessage(null);
  };
  const editTiming = (i: number, patch: Partial<Timing>) => {
    setTimings((all) => all.map((t, j) => (j === i ? { ...t, ...patch } : t)));
    touch();
  };

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      setData(await api<Setup>(path, { method: "PUT", body: { ...bodyOf(draft), timings } }));
      setMessage({ tone: "ok", text: "Saved. The app uses this for the next show entered here." });
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-strong">Usual prices</h3>
        <p className="mt-0.5 text-sm text-faint">
          {data.savedAt
            ? "Used for a movie that has no price of its own. More vehicles than spaces is marked in your report, not blocked."
            : "This is a starter list. Put in this theatre's items and prices, then save."}
        </p>
      </div>
      <PriceEditor
        draft={draft}
        spaces
        onChange={(d) => {
          setDraft(d);
          touch();
        }}
      />

      <div className={`${card} p-4`}>
        <h4 className="text-sm font-semibold text-strong">Show timings</h4>
        <p className="mt-0.5 text-sm text-faint">The shows a screen has on a normal day. Representatives can add an extra show.</p>
        <div className="mt-3 max-w-md space-y-2">
          {timings.map((t, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_128px_28px] items-center gap-2">
              <input aria-label={`Show ${i + 1} name`} className={field} value={t.label} maxLength={40} onChange={(e) => editTiming(i, { label: e.target.value })} />
              <input aria-label={`${t.label || `Show ${i + 1}`} start time`} type="time" className={field} value={t.time} onChange={(e) => editTiming(i, { time: e.target.value })} />
              {timings.length > 1 && (
                <RemoveButton
                  label={`Remove ${t.label || `show ${i + 1}`}`}
                  onClick={() => {
                    setTimings((all) => all.filter((_, j) => j !== i));
                    touch();
                  }}
                />
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setTimings((all) => [...all, { key: "", label: "", time: "" }]);
              touch();
            }}
            className="text-sm font-medium text-brand-700 hover:underline"
          >
            Add show time
          </button>
        </div>
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <button onClick={save} disabled={busy || (!changed && data.savedAt !== null)} className={primary}>
        {busy ? "Saving…" : "Save prices and timings"}
      </button>
    </div>
  );
}
