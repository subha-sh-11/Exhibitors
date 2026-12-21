"use client";

import { useId, useState } from "react";
import type { TheatreInfo } from "@/backend/theatres";
import { field } from "@/frontend/common/ui";

/** Past this many matches, the list asks for a few more letters. */
const SHOWN = 60;

/** The chosen theatres, and a box to find and add more: one at a time, or every match at once. */
export default function TheatrePicker({
  theatres,
  chosen,
  onChange,
}: {
  theatres: TheatreInfo[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const listId = useId();
  const byId = new Map(theatres.map((t) => [t.id, t]));
  const words = search.trim().toLowerCase();
  const left = theatres
    .filter((t) => !chosen.includes(t.id) && (!words || `${t.name} ${t.centre} ${t.district} ${t.region}`.toLowerCase().includes(words)))
    .sort((a, b) => a.name.localeCompare(b.name));
  // With a search, the first choice adds every match, such as every theatre in a region.
  const all = words && left.length > 1;
  const options = left.slice(0, SHOWN);
  const total = options.length + (all ? 1 : 0);

  const add = (ids: string[]) => {
    onChange([...chosen, ...ids]);
    setSearch("");
    setAt(0);
  };
  const pick = (i: number) => (all && i === 0 ? add(left.map((t) => t.id)) : options[i - (all ? 1 : 0)] && add([options[i - (all ? 1 : 0)].id]));
  const place = (t?: TheatreInfo) => (t ? [...new Set([t.centre, t.district, t.region].filter(Boolean))].join(", ") : "");

  return (
    <div className="space-y-3">
      {chosen.length ? (
        <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
          {chosen.map((id) => {
            const t = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-semibold text-strong">{t?.name ?? "A removed theatre"}</b>
                  <span className="block truncate text-xs text-faint">{place(t)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChange(chosen.filter((x) => x !== id))}
                  aria-label={`Remove ${t?.name ?? "theatre"}`}
                  className="shrink-0 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-body hover:bg-chip"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-faint">No theatre yet.</p>
      )}
      {chosen.length > 3 && (
        <button type="button" onClick={() => onChange([])} className="text-xs font-medium text-faint hover:text-strong hover:underline">
          Remove all {chosen.length}
        </button>
      )}

      <div className="relative">
        <input
          role="combobox"
          aria-expanded={open && total > 0}
          aria-controls={listId}
          aria-label="Add a theatre"
          aria-activedescendant={open && total ? `${listId}-${at}` : undefined}
          value={search}
          placeholder="+ Add a theatre… (search by name, place or region)"
          onChange={(e) => {
            setSearch(e.target.value);
            setAt(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              setAt((i) => (total ? (i + (e.key === "ArrowDown" ? 1 : total - 1)) % total : 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (open && total) pick(at);
            } else if (e.key === "Escape" && open) {
              // Closes the list, not the drawer.
              e.stopPropagation();
              setOpen(false);
            }
          }}
          className={field}
        />
        {open && (
          <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border border-line bg-surface py-1 shadow-lg">
            {total === 0 && <li className="px-3 py-2 text-sm text-faint">{left.length || !theatres.length ? "No theatre matches that." : "Every theatre is chosen."}</li>}
            {all && (
              <li
                id={`${listId}-0`}
                role="option"
                aria-selected={at === 0}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(0)}
                onMouseEnter={() => setAt(0)}
                className={`cursor-pointer border-b border-line px-3 py-2 text-sm font-semibold text-brand-700 ${at === 0 ? "bg-muted" : ""}`}
              >
                Add all {left.length} that match &ldquo;{search.trim()}&rdquo;
              </li>
            )}
            {options.map((t, i) => {
              const n = i + (all ? 1 : 0);
              return (
                <li
                  key={t.id}
                  id={`${listId}-${n}`}
                  role="option"
                  aria-selected={at === n}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(n)}
                  onMouseEnter={() => setAt(n)}
                  className={`flex cursor-pointer items-baseline gap-2 px-3 py-1.5 text-sm ${at === n ? "bg-muted" : ""}`}
                >
                  <span className="truncate font-medium text-strong">{t.name}</span>
                  <span className="truncate text-xs text-faint">{place(t)}</span>
                </li>
              );
            })}
            {left.length > SHOWN && <li className="px-3 py-2 text-xs text-faint">{left.length - SHOWN} more. Type a few letters to find one.</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
