"use client";

import type { PriceList } from "@/shared/lines";
import { card, field, RemoveButton } from "./ui";

// The office's ticket, canteen, parking and other prices, for a theatre or for a movie.

type Row = { name: string; price: string; spaces: string };
export type PriceDraft = { tickets: Row[]; canteen: Row[]; parking: Row[]; other: Row[] };

const shown = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : Number.isInteger(n) ? String(n) : n.toFixed(2);
const value = (s: string) => (s.trim() === "" ? null : s.trim());

export function draftOf(list: PriceList): PriceDraft {
  return {
    tickets: list.tickets.map((i) => ({ name: i.item, price: shown(i.price), spaces: "" })),
    canteen: list.canteen.map((i) => ({ name: i.item, price: shown(i.price), spaces: "" })),
    parking: list.parking.map((p) => ({ name: p.type, price: shown(p.rate), spaces: shown(p.slots) })),
    other: list.other.map((i) => ({ name: i.item, price: shown(i.price), spaces: "" })),
  };
}

/** What the server reads. For a movie, a row with no price means "use the usual price", so it isn't kept. */
export function bodyOf(draft: PriceDraft, pricedOnly = false) {
  const keep = (rows: Row[]) => rows.filter((r) => !pricedOnly || r.price.trim() !== "");
  const items = (rows: Row[]) => keep(rows).map((r) => ({ item: r.name, price: value(r.price) }));
  return {
    tickets: items(draft.tickets),
    canteen: items(draft.canteen),
    parking: keep(draft.parking).map((r) => ({ type: r.name, rate: value(r.price), slots: value(r.spaces) })),
    other: items(draft.other),
  };
}

const SECTIONS = [
  { key: "tickets", title: "Tickets, GST included", name: "Seat class", price: "Price", add: "Add seat class", example: "Balcony", empty: "No seat classes." },
  { key: "canteen", title: "Canteen", name: "Item", price: "Price", add: "Add item", example: "Popcorn", empty: "No canteen items." },
  { key: "parking", title: "Parking", name: "Vehicle", price: "Rate", add: "Add vehicle type", example: "Two-wheeler", empty: "No parking." },
  {
    key: "other",
    title: "Other income",
    name: "What it is",
    price: "Price",
    add: "Add other income",
    example: "Name it",
    empty: "Anything else you charge for at a show. Add it here and it appears in the app.",
  },
] as const;

export default function PriceEditor({
  draft,
  onChange,
  usual,
  spaces = false,
}: {
  draft: PriceDraft;
  onChange: (d: PriceDraft) => void;
  /** The price used where a box is left empty, by lower-case name. */
  usual?: Record<keyof PriceDraft, Record<string, number | null>>;
  /** Ask for parking spaces too. */
  spaces?: boolean;
}) {
  const box = (s: (typeof SECTIONS)[number]) => {
    const rows = draft[s.key];
    const set = (next: Row[]) => onChange({ ...draft, [s.key]: next });
    const edit = (i: number, patch: Partial<Row>) => set(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const withSpaces = spaces && s.key === "parking";
    const columns = withSpaces ? "grid-cols-[minmax(0,1fr)_76px_76px_28px]" : "grid-cols-[minmax(0,1fr)_88px_28px]";
    return (
      <section key={s.key} className={`${card} p-4`}>
        <h4 className="text-sm font-semibold text-strong">{s.title}</h4>
        {rows.length === 0 ? (
          <p className="mt-2 text-sm text-faint">{s.empty}</p>
        ) : (
          <div className="mt-3 space-y-2">
            <div className={`grid ${columns} gap-2 text-xs text-faint`}>
              <span>{s.name}</span>
              {withSpaces && <span>Spaces</span>}
              <span>{s.price} ₹</span>
              <span />
            </div>
            {rows.map((r, i) => {
              const normal = usual?.[s.key][r.name.trim().toLowerCase()];
              return (
                <div key={i} className={`grid ${columns} items-center gap-2`}>
                  <input
                    aria-label={`${s.title}: ${s.name.toLowerCase()} ${i + 1}`}
                    className={`${field} !px-2`}
                    value={r.name}
                    maxLength={60}
                    placeholder={s.example}
                    onChange={(e) => edit(i, { name: e.target.value })}
                  />
                  {withSpaces && (
                    <input
                      aria-label={`Spaces for ${r.name || "this vehicle"}`}
                      className={`${field} !px-2 text-right`}
                      inputMode="numeric"
                      value={r.spaces}
                      onChange={(e) => edit(i, { spaces: e.target.value.replace(/\D/g, "") })}
                    />
                  )}
                  <input
                    aria-label={`${s.price} of ${r.name || "this item"}`}
                    className={`${field} !px-2 text-right`}
                    inputMode="decimal"
                    value={r.price}
                    placeholder={shown(normal)}
                    onChange={(e) => edit(i, { price: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                  <RemoveButton label={`Remove ${r.name || "row"}`} onClick={() => set(rows.filter((_, j) => j !== i))} />
                </div>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={() => set([...rows, { name: "", price: "", spaces: "" }])}
          className="mt-3 text-sm font-medium text-brand-700 hover:underline"
        >
          {s.add}
        </button>
      </section>
    );
  };
  // Two columns that each stack their own boxes, so a short box doesn't leave a hole under it beside a tall one.
  // Where four fit side by side, the columns step aside and the boxes sit in one row.
  const column = `flex flex-col gap-4 ${spaces ? "" : "2xl:contents"}`;
  return (
    <div className={`grid items-start gap-4 ${spaces ? "xl:grid-cols-2" : "lg:grid-cols-2 2xl:grid-cols-4"}`}>
      <div className={column}>
        {box(SECTIONS[0])}
        {box(SECTIONS[2])}
      </div>
      <div className={column}>
        {box(SECTIONS[1])}
        {box(SECTIONS[3])}
      </div>
    </div>
  );
}
