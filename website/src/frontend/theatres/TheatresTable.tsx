"use client";

import { useMemo, useState } from "react";
import type { Manager } from "@/backend/managers";
import type { TheatreSummary } from "@/backend/theatres";
import { count, rs } from "@/frontend/common/format";
import RowGroups, { rowGrid } from "@/frontend/common/RowGroups";
import { danger, Flag, openLink, secondary } from "@/frontend/common/ui";
import { ALL_THEATRES, districtsOf, matchesTheatre, pill, TheatreFilterBar } from "./TheatreFilters";

export type Only = "all" | "noprice" | "nomanager";

export const missingPrice = (t: TheatreSummary) => !t.tickets.length || t.tickets.some((x) => x.price == null);

/** Every theatre, by kind, with what each still needs: a price, a manager. */
export default function TheatresTable({
  theatres,
  managersOf,
  only,
  onOnly,
  onOpen,
  onEdit,
  onDelete,
}: {
  theatres: TheatreSummary[];
  managersOf: (id: string) => Manager[];
  only: Only;
  onOnly: (only: Only) => void;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (theatre: TheatreSummary) => void;
}) {
  const [filter, setFilter] = useState(ALL_THEATRES);

  const districts = useMemo(() => districtsOf(theatres, filter.region), [theatres, filter.region]);
  const counts = {
    noprice: theatres.filter(missingPrice).length,
    nomanager: theatres.filter((t) => !managersOf(t.id).length).length,
  };
  const rows = theatres.filter(
    (t) =>
      matchesTheatre({ ...t, place: t.centre }, filter) &&
      (only === "all" ||
        (only === "noprice" && missingPrice(t)) ||
        (only === "nomanager" && !managersOf(t.id).length))
  );
  const groups = (
    [
      ["Multiplex", rows.filter((t) => t.type === "multiplex")],
      ["Single screen", rows.filter((t) => t.type === "single")],
    ] as const
  )
    .filter(([, items]) => items.length)
    .map(([label, items]) => ({ label, items: [...items] }));

  const chip = (key: Only, n: number, label: string, bad = false) => (
    <button key={key} type="button" aria-pressed={only === key} onClick={() => onOnly(only === key ? "all" : key)} className={pill(only === key)}>
      {label}{" "}
      <b className={`ml-1 tabular-nums ${bad && n > 0 && only !== key ? "text-rose-600 dark:text-rose-400" : ""}`}>{count(n)}</b>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {chip("all", theatres.length, "All theatres")}
        {chip("noprice", counts.noprice, "Missing a price", true)}
        {chip("nomanager", counts.nomanager, "No manager", true)}
      </div>

      <TheatreFilterBar filter={filter} onChange={setFilter} districts={districts} shown={rows.length} />

      <RowGroups
        // Capped widths, so a wide screen doesn't open gaps between the columns. The managers take what's left.
        columns="minmax(0,22rem) minmax(0,30rem) 11rem minmax(7rem,1fr) 9rem"
        head={["Theatre", "Ticket prices", "Seats and full house", "Managers"]}
        groups={groups}
        noun={["theatre", "theatres"]}
        empty={theatres.length ? "No theatres match." : "No theatres yet. Add one, or import the centres list from Excel."}
        row={(t) => {
          const managers = managersOf(t.id);
          return (
            <div key={t.id} className={`${rowGrid} relative border-b border-line px-5 py-3.5 last:border-0 hover:bg-muted`}>
              <span className="min-w-0">
                <span className="flex items-baseline gap-3">
                  {t.no != null && <span className="w-6 shrink-0 text-sm tabular-nums text-faint">{t.no}</span>}
                  <button type="button" onClick={() => onOpen(t.id)} className={`${openLink} truncate text-left text-sm !font-semibold`}>{t.name}</button>
                </span>
                <span className={`block truncate text-xs text-faint ${t.no != null ? "pl-9" : ""}`}>
                  {[...new Set([t.centre, t.district, t.region].filter(Boolean))].join(", ")} · {t.screens.length} {t.screens.length === 1 ? "screen" : "screens"}
                </span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {t.tickets.map((x) => (
                  <span
                    key={x.item}
                    className={`rounded-md border px-2 py-0.5 text-sm ${
                      x.price == null ? "border-amber-300 text-amber-800 dark:border-amber-500/40 dark:text-amber-300" : "border-line text-body"
                    }`}
                  >
                    {x.item} <b className="font-semibold text-strong">{x.price == null ? "No price" : rs(x.price)}</b>
                  </span>
                ))}
                {!t.tickets.length && <Flag>No price</Flag>}
              </span>
              <span>
                {t.seats ? <b className="block text-sm font-semibold tabular-nums text-strong">{count(t.seats)} seats</b> : <Flag>No seats</Flag>}
                {t.fullHouse > 0 && <span className="block text-xs tabular-nums text-faint">{rs(t.fullHouse)}</span>}
              </span>
              <span className="line-clamp-2 text-sm text-body">{managers.length ? managers.map((m) => m.name).join(", ") : <Flag>No manager</Flag>}</span>
              <span className="relative z-10 flex gap-1 md:justify-end">
                <button type="button" aria-label={`Edit ${t.name}`} onClick={() => onEdit(t.id)} className={`${secondary} !px-2.5 !py-1.5`}>Edit</button>
                <button type="button" aria-label={`Delete ${t.name}`} onClick={() => onDelete(t)} className={`${danger} !px-2.5 !py-1.5`}>Delete</button>
              </span>
            </div>
          );
        }}
      />
    </div>
  );
}
