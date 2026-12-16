"use client";

import { useState } from "react";
import RepAvatar from "@/components/RepAvatar";
import { card, danger, field, Label, Notice, PageHead, primary, secondary } from "@/components/ui";
import { api, messageOf, useApi } from "@/lib/api";
import type { Rep } from "@/lib/exhibitor/reps";
import type { TheatreInfo } from "@/lib/exhibitor/theatres";

export default function RepresentativesPage() {
  const { data, error, load } = useApi<{ reps: Rep[] }>("/api/reps");
  const { data: theatreData } = useApi<{ theatres: TheatreInfo[] }>("/api/theatres");
  const [open, setOpen] = useState<string | "new" | null>(null);
  const [problem, setProblem] = useState("");
  const reps = data?.reps ?? [];
  const theatres = theatreData?.theatres ?? [];
  const nameOf = new Map(theatres.map((t) => [t.id, t.name]));

  async function act(work: () => Promise<unknown>) {
    setProblem("");
    try {
      await work();
      await load();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }
  const saved = async () => {
    await load();
    setOpen(null);
  };

  return (
    <div className="space-y-5">
      <PageHead
        title="Representatives"
        actions={open !== "new" && <button onClick={() => setOpen("new")} className={primary}>Add representative</button>}
      >
        The people who enter shows in the phone app. They sign in with their phone number and see only their own theatres.
      </PageHead>
      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {open === "new" && (
        <div className={`${card} p-5`}>
          <RepForm theatres={theatres} reps={reps} onSaved={saved} onCancel={() => setOpen(null)} />
        </div>
      )}

      <ul className="space-y-2">
        {reps.length === 0 && open !== "new" && (
          <li className={`${card} px-4 py-8 text-center text-sm text-faint`}>{data ? "No representatives yet. Add the first one." : "Loading…"}</li>
        )}
        {reps.map((r) => (
          <li key={r.id} className={`${card} px-4 py-3`}>
            {open === r.id ? (
              <RepForm rep={r} theatres={theatres} reps={reps} onSaved={saved} onCancel={() => setOpen(null)} />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <RepAvatar name={r.name} color={r.color} size={38} />
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate text-sm font-medium text-strong">
                    {r.name}
                    {!r.active && <span className="ml-2 rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">Switched off</span>}
                  </p>
                  <p className="truncate text-sm text-faint">{[r.phone, r.region].filter(Boolean).join(", ")}</p>
                  <p className={`truncate text-sm ${r.theatreIds.length ? "text-body" : "text-amber-700 dark:text-amber-300"}`}>
                    {r.theatreIds.length ? r.theatreIds.map((id) => nameOf.get(id) ?? id).join(", ") : "No theatres yet"}
                  </p>
                </div>
                <button onClick={() => setOpen(r.id)} className={secondary}>Edit</button>
                <button onClick={() => act(() => api(`/api/reps/${r.id}`, { method: "PATCH", body: { active: !r.active } }))} className={secondary}>
                  {r.active ? "Switch off" : "Switch on"}
                </button>
                {!r.active && (
                  <button
                    onClick={() =>
                      confirm(`Delete ${r.name}? Shows they entered stay.`) && act(() => api(`/api/reps/${r.id}`, { method: "DELETE" }))
                    }
                    className={danger}
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RepForm({
  rep,
  reps,
  theatres,
  onSaved,
  onCancel,
}: {
  rep?: Rep;
  reps: Rep[];
  theatres: TheatreInfo[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({ name: rep?.name ?? "", phone: rep?.phone ?? "", region: rep?.region ?? "" });
  const [mine, setMine] = useState(() => new Set(rep?.theatreIds));
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const holder = (id: string) => reps.find((r) => r.id !== rep?.id && r.theatreIds.includes(id));
  const found = theatres.filter((t) => `${t.name} ${t.centre} ${t.district}`.toLowerCase().includes(search.trim().toLowerCase()));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api(rep ? `/api/reps/${rep.id}` : "/api/reps", {
        method: rep ? "PATCH" : "POST",
        body: { ...form, theatreIds: [...mine] },
      });
      onSaved();
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Label text="Name">
          <input className={field} value={form.name} maxLength={80} required autoFocus onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Phone number">
          <input type="tel" className={field} value={form.phone} maxLength={30} required onChange={(e) => set({ phone: e.target.value })} />
        </Label>
        <Label text="Area">
          <input className={field} value={form.region} maxLength={80} onChange={(e) => set({ region: e.target.value })} />
        </Label>
      </div>

      <div>
        <p className="mb-1 text-xs font-medium text-faint">Theatres ({mine.size} chosen)</p>
        {theatres.length === 0 ? (
          <p className="text-sm text-faint">No theatres yet. Add them under Theatres, then choose them here.</p>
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
              {found.map((t) => {
                const other = holder(t.id);
                return (
                  <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={mine.has(t.id)}
                      onChange={() =>
                        setMine((now) => {
                          const next = new Set(now);
                          if (!next.delete(t.id)) next.add(t.id);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate text-strong">
                      {t.name} <span className="text-faint">{t.centre}</span>
                    </span>
                    {other && (
                      <span className="shrink-0 text-xs text-amber-700 dark:text-amber-300">
                        {mine.has(t.id) ? `Moves from ${other.name}` : `With ${other.name}`}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : rep ? "Save changes" : "Add representative"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
