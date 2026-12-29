"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

export type RowGroup<T> = { label: string; items: T[] };

export const Chevron = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 6l4 4-4 4" />
  </svg>
);

/** The grid every row and the heading share. Rows lay themselves out on it with rowGrid. */
export const rowGrid = "grid grid-cols-1 gap-x-4 gap-y-1 md:[grid-template-columns:var(--cols)] md:items-center";

/** Rows under headings that fold away, with column titles that stay in view. */
export default function RowGroups<T>({
  columns,
  head,
  groups,
  noun,
  empty,
  row,
}: {
  /** CSS grid columns for a computer screen. On a phone each row stacks. */
  columns: string;
  head: string[];
  groups: RowGroup<T>[];
  noun: [string, string];
  empty: ReactNode;
  row: (item: T) => ReactNode;
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const allClosed = groups.length > 0 && groups.every((g) => closed.has(g.label));
  const toggle = (label: string) =>
    setClosed((now) => {
      const next = new Set(now);
      if (!next.delete(label)) next.add(label);
      return next;
    });

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface" style={{ "--cols": columns } as CSSProperties}>
      <div className={`${rowGrid} sticky top-0 z-10 hidden border-b border-brand-100 bg-brand-50 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-brand-700 md:grid`}>
        {head.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
        <span className="text-right">
          {groups.length > 1 && (
            <button
              type="button"
              onClick={() => setClosed(allClosed ? new Set() : new Set(groups.map((g) => g.label)))}
              className="normal-case tracking-normal text-brand-700 hover:underline"
            >
              {allClosed ? "Open all" : "Fold all"}
            </button>
          )}
        </span>
      </div>
      {groups.map((g) => {
        const open = !closed.has(g.label);
        return (
          <section key={g.label}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggle(g.label)}
              className="flex w-full items-center gap-2 border-b border-line bg-brand-50 px-5 py-2.5 text-left text-sm"
            >
              <Chevron className={`text-brand-700 transition-transform ${open ? "rotate-90" : ""}`} />
              <b className="flex-1 font-semibold text-brand-700">{g.label}</b>
              <span className="tabular-nums text-brand-700/80">
                {g.items.length.toLocaleString("en-IN")} {g.items.length === 1 ? noun[0] : noun[1]}
              </span>
            </button>
            {open && g.items.map(row)}
          </section>
        );
      })}
      {!groups.length && <div className="px-5 py-8 text-center text-sm text-faint">{empty}</div>}
    </div>
  );
}
