"use client";

import { count } from "@/frontend/common/format";
import { field } from "@/frontend/common/ui";
import { REGIONS } from "@/shared/regions";

export type Kind = "all" | "multiplex" | "single";
export type TheatreFilter = { region: string; district: string; kind: Kind; search: string };
export const ALL_THEATRES: TheatreFilter = { region: "all", district: "all", kind: "all", search: "" };

type Place = { name: string; place: string; region: string; district: string; type: "multiplex" | "single" };

export const pill = (on: boolean) =>
  `rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
    on ? "border-strong bg-strong text-canvas" : "border-line bg-surface text-body hover:bg-chip"
  }`;

/** Whether a theatre is in the region and district and of the type chosen, and has the words searched for. */
export function matchesTheatre(t: Place, f: TheatreFilter) {
  const words = f.search.trim().toLowerCase();
  return (
    (f.region === "all" || t.region === f.region) &&
    (f.district === "all" || t.district === f.district) &&
    (f.kind === "all" || t.type === f.kind) &&
    (!words || `${t.name} ${t.place} ${t.district} ${t.region}`.toLowerCase().includes(words))
  );
}

/** The districts there are theatres in, in the region chosen. */
export const districtsOf = (list: { region: string; district: string }[], region: string) =>
  [...new Set(list.filter((t) => region === "all" || t.region === region).map((t) => t.district).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Region, district, type and search, and how many theatres they leave. */
export function TheatreFilterBar({
  filter,
  onChange,
  districts,
  shown,
}: {
  filter: TheatreFilter;
  onChange: (f: TheatreFilter) => void;
  districts: string[];
  shown: number;
}) {
  const set = (patch: Partial<TheatreFilter>) => onChange({ ...filter, ...patch });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Region" value={filter.region} onChange={(e) => set({ region: e.target.value, district: "all" })} className="min-w-44 rounded-md border border-line bg-surface px-3 py-2 text-sm text-body outline-none focus:border-brand-400">
        <option value="all">All regions</option>
        {REGIONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <select aria-label="District" value={filter.district} onChange={(e) => set({ district: e.target.value })} className="min-w-44 rounded-md border border-line bg-surface px-3 py-2 text-sm text-body outline-none focus:border-brand-400">
        <option value="all">All districts</option>
        {districts.map((d) => (
          <option key={d}>{d}</option>
        ))}
      </select>
      <div className="flex gap-1.5" role="group" aria-label="Type">
        {(
          [
            ["all", "All types"],
            ["multiplex", "Multiplex"],
            ["single", "Single screen"],
          ] as [Kind, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter.kind === k} onClick={() => set({ kind: k })} className={pill(filter.kind === k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="relative min-w-56 flex-1 basis-64">
        <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" />
          <path d="M13.2 13.2 17 17" />
        </svg>
        <input type="search" aria-label="Search theatres" value={filter.search} onChange={(e) => set({ search: e.target.value })} placeholder="Search theatre or place" className={`${field} pl-9`} />
      </div>
      <span className="text-sm tabular-nums text-faint">
        {count(shown)} {shown === 1 ? "theatre" : "theatres"}
      </span>
    </div>
  );
}
