"use client";

import type { PriceList } from "@/shared/lines";
import { card, field, RemoveButton } from "./ui";

// Ticket prices by seat class, for a theatre or for a movie.

export type PriceDraft = { name: string; price: string }[];

const shown = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : Number.isInteger(n) ? String(n) : n.toFixed(2);

export const draftOf = (list: PriceList): PriceDraft => list.tickets.map((t) => ({ name: t.item, price: shown(t.price) }));

/** What the server reads. For a movie, a class with no price means "use the usual price", so it isn't kept. */
export const bodyOf = (draft: PriceDraft, pricedOnly = false) => ({
  tickets: draft.filter((r) => !pricedOnly || r.price.trim()).map((r) => ({ item: r.name, price: r.price.trim() || null })),
});

const columns = "grid-cols-[minmax(0,1fr)_112px_28px]";

export default function PriceEditor({
  draft,
  onChange,
  usual,
}: {
  draft: PriceDraft;
  onChange: (d: PriceDraft) => void;
  /** The price used where a box is left empty, by lower-case name. */
  usual?: Record<string, number | null>;
}) {
  const edit = (i: number, patch: Partial<PriceDraft[number]>) => onChange(draft.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <section className={`${card} max-w-md p-4`}>
      {draft.length === 0 ? (
        <p className="text-sm text-faint">No seat classes yet.</p>
      ) : (
        <div className="space-y-2">
          <div className={`grid ${columns} gap-2 text-xs text-faint`}>
            <span>Seat class</span>
            <span className="text-right">₹, GST included</span>
            <span />
          </div>
          {draft.map((r, i) => (
            <div key={i} className={`grid ${columns} items-center gap-2`}>
              <input
                aria-label={`Seat class ${i + 1}`}
                className={`${field} !px-2`}
                value={r.name}
                maxLength={60}
                placeholder="Balcony"
                onChange={(e) => edit(i, { name: e.target.value })}
              />
              <input
                aria-label={`Price of ${r.name || "this class"}`}
                className={`${field} !px-2 text-right`}
                inputMode="decimal"
                value={r.price}
                placeholder={shown(usual?.[r.name.trim().toLowerCase()])}
                onChange={(e) => edit(i, { price: e.target.value.replace(/[^\d.]/g, "") })}
              />
              <RemoveButton label={`Remove ${r.name || "row"}`} onClick={() => onChange(draft.filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
      )}
      <button type="button" onClick={() => onChange([...draft, { name: "", price: "" }])} className="mt-3 text-sm font-medium text-brand-700 hover:underline">
        Add seat class
      </button>
    </section>
  );
}
