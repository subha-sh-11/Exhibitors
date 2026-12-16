"use client";

import { useState } from "react";
import type { MovieInfo, MovieStatus } from "@/backend/movies";
import { api, messageOf } from "@/frontend/common/api";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";

export const STATUS_NAMES: Record<MovieStatus, string> = {
  setting_up: "Setting up",
  running: "Running",
  finished: "Finished",
};

/** Adds a movie, or changes one. */
export default function MovieForm({
  movie,
  onSaved,
  onCancel,
}: {
  movie?: MovieInfo;
  onSaved: (m: MovieInfo) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: movie?.name ?? "",
    language: movie?.language ?? "",
    releaseOn: movie?.releaseOn ?? "",
    status: movie?.status ?? ("running" as MovieStatus),
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const d = await api<{ movie: MovieInfo }>(movie ? `/api/movies/${movie.id}` : "/api/movies", {
        method: movie ? "PATCH" : "POST",
        body: form,
      });
      onSaved(d.movie);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Movie name">
          <input className={field} value={form.name} maxLength={120} required autoFocus onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Language">
          <input className={field} value={form.language} maxLength={40} onChange={(e) => set({ language: e.target.value })} />
        </Label>
        <Label text="Release date">
          <input type="date" className={field} value={form.releaseOn} onChange={(e) => set({ releaseOn: e.target.value })} />
        </Label>
        <Label text="Status">
          <select className={field} value={form.status} onChange={(e) => set({ status: e.target.value as MovieStatus })}>
            {Object.entries(STATUS_NAMES).map(([key, name]) => (
              <option key={key} value={key}>{name}</option>
            ))}
          </select>
        </Label>
      </div>
      <p className="text-sm text-faint">
        {form.status === "setting_up" && "Representatives can see it's coming, but can't enter shows yet."}
        {form.status === "running" && "Representatives can enter its shows from the release date."}
        {form.status === "finished" && "No more shows can be entered. Its income stays in your reports."}
      </p>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !form.name.trim()} className={primary}>{busy ? "Saving…" : movie ? "Save movie" : "Add movie"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
