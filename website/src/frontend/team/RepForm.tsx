"use client";

import { useState } from "react";
import type { Rep } from "@/backend/reps";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf } from "@/frontend/common/api";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { MIN_PASSWORD } from "@/shared/sign-in";

/** Adds a representative, or changes one, and chooses their theatres. */
export default function RepForm({
  rep,
  reps,
  theatres,
  onSaved,
  onCancel,
}: {
  rep?: Rep;
  reps: Rep[];
  theatres: TheatreInfo[];
  /** password is set when a new one was typed. */
  onSaved: (rep: Rep, password: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({ name: rep?.name ?? "", phone: rep?.phone ?? "", region: rep?.region ?? "", username: rep?.username ?? "", password: "" });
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
      const d = await api<{ rep: Rep }>(rep ? `/api/reps/${rep.id}` : "/api/reps", {
        method: rep ? "PATCH" : "POST",
        body: { ...form, password: form.username ? form.password : "", theatreIds: [...mine] },
      });
      onSaved(d.rep, form.password);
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
        <Label text="Phone number (they sign in with a code)">
          <input type="tel" className={field} value={form.phone} maxLength={30} required={!form.username} onChange={(e) => set({ phone: e.target.value })} />
        </Label>
        <Label text="Area (if you like)">
          <input className={field} value={form.region} maxLength={80} onChange={(e) => set({ region: e.target.value })} />
        </Label>
        <Label text="Username (to sign in with a password instead)">
          <input className={field} value={form.username} maxLength={40} autoCapitalize="none" autoComplete="off" onChange={(e) => set({ username: e.target.value })} />
        </Label>
        {form.username && (
          <Label text={rep?.username ? "New password (empty keeps the old one)" : "Password"}>
            <input className={field} value={form.password} minLength={MIN_PASSWORD} required={!rep?.username} autoComplete="off" onChange={(e) => set({ password: e.target.value })} />
          </Label>
        )}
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
