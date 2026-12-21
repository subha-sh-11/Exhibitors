"use client";

import { useState, type ReactNode } from "react";
import type { TheatreInfo } from "@/backend/theatres";

/** Ticks theatres in a long list, with a search once there are many. */
export default function TheatreChecklist({
  theatres,
  chosen,
  onChange,
  note,
}: {
  theatres: TheatreInfo[];
  chosen: Set<string>;
  onChange: (next: Set<string>) => void;
  /** Said beside a theatre, such as who has it now. */
  note?: (t: TheatreInfo) => ReactNode;
}) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const found = theatres.filter((t) => `${t.name} ${t.centre} ${t.district}`.toLowerCase().includes(words));
  const allFound = found.length > 0 && found.every((t) => chosen.has(t.id));

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };
  const toggleFound = () => {
    const next = new Set(chosen);
    for (const t of found) {
      if (allFound) next.delete(t.id);
      else next.add(t.id);
    }
    onChange(next);
  };

  return (
    <div>
      <p className="mb-1 text-xs font-medium text-faint">Theatres ({chosen.size} chosen)</p>
      {theatres.length === 0 ? (
        <p className="text-sm text-faint">No theatres yet. Add them under Theatres, then choose them here.</p>
      ) : (
        <div className="max-w-xl rounded-md border border-line">
          {theatres.length > 8 && (
            <div className="flex items-center border-b border-line">
              <input
                aria-label="Search theatres"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by theatre, centre or district"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-body outline-none"
              />
              {words && found.length > 1 && (
                <button type="button" onClick={toggleFound} className="shrink-0 px-3 py-2 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                  {allFound ? `Untick these ${found.length}` : `Tick all ${found.length}`}
                </button>
              )}
            </div>
          )}
          <div className="max-h-56 overflow-y-auto p-1">
            {found.length === 0 && <p className="px-2 py-1.5 text-sm text-faint">No theatre matches that.</p>}
            {found.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-muted">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={chosen.has(t.id)} onChange={() => toggle(t.id)} />
                <span className="min-w-0 flex-1 truncate text-strong">
                  {t.name} <span className="text-faint">{t.centre}</span>
                </span>
                {note?.(t)}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
