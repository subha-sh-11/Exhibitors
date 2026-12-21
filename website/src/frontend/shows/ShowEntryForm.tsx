"use client";

import { useState, type FormEvent } from "react";
import { count, rs } from "@/frontend/common/format";
import { danger, field, primary, secondary } from "@/frontend/common/ui";
import { lineAmount, showTotals, ticketsSold, type ShowLines } from "@/shared/lines";

// What one show sold, typed in at the office the way a theatre's manager sends it from the phone.

type Kind = keyof ShowLines;
type Row = { name: string; price: string; sold: string; slots: number | null; added: boolean };
type Rows = Record<Kind, Row[]>;

const PARTS: { key: Kind; title: string; name: string; price: string; sold: string }[] = [
  { key: "tickets", title: "Tickets", name: "Class", price: "Price", sold: "Sold" },
  { key: "canteen", title: "Canteen", name: "Item", price: "Price", sold: "Sold" },
  { key: "parking", title: "Parking", name: "Vehicle", price: "Rate", sold: "Vehicles" },
  { key: "other", title: "Other income", name: "Item", price: "Price", sold: "Number" },
];

const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
const value = (s: string) => (s.trim() === "" ? null : Number(s));

function rowsOf(lines: ShowLines): Rows {
  const items = (list: ShowLines["tickets"]) => list.map((l) => ({ name: l.item, price: text(l.price), sold: text(l.qty), slots: null, added: false }));
  return {
    tickets: items(lines.tickets),
    canteen: items(lines.canteen),
    parking: lines.parking.map((l) => ({ name: l.type, price: text(l.rate), sold: text(l.vehicles), slots: l.slots, added: false })),
    other: items(lines.other),
  };
}

function linesOf(rows: Rows): ShowLines {
  const items = (list: Row[]) => list.map((r) => ({ item: r.name.trim(), price: value(r.price), qty: value(r.sold) }));
  return {
    tickets: items(rows.tickets),
    canteen: items(rows.canteen),
    parking: rows.parking.map((r) => ({ type: r.name.trim(), rate: value(r.price), vehicles: value(r.sold), slots: r.slots })),
    other: items(rows.other),
  };
}

export default function ShowEntryForm({
  initial,
  seats,
  busy,
  entered,
  onSave,
  onDidNotRun,
  onClear,
  onCancel,
}: {
  initial: ShowLines;
  seats: number;
  busy: boolean;
  /** Already sent, so it can be cleared. */
  entered: boolean;
  onSave: (lines: ShowLines) => void;
  onDidNotRun: (reason: string) => void;
  onClear: () => void;
  onCancel: () => void;
}) {
  const [rows, setRows] = useState<Rows>(() => rowsOf(initial));
  const [notRun, setNotRun] = useState<string | null>(null);
  const lines = linesOf(rows);
  // A half-typed number counts as nothing until it's a number.
  const totals = showTotals(lines);
  const audience = ticketsSold(lines.tickets);

  const change = (kind: Kind, i: number, part: Partial<Row>) =>
    setRows((r) => ({ ...r, [kind]: r[kind].map((row, j) => (j === i ? { ...row, ...part } : row)) }));
  const add = (kind: Kind) => setRows((r) => ({ ...r, [kind]: [...r[kind], { name: "", price: "", sold: "", slots: null, added: true }] }));
  const drop = (kind: Kind, i: number) => setRows((r) => ({ ...r, [kind]: r[kind].filter((_, j) => j !== i) }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (notRun !== null) onDidNotRun(notRun.trim());
    else onSave(lines);
  };

  const small = `${field} px-2 py-1.5 text-right tabular-nums`;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-canvas p-4">
      {notRun === null ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {PARTS.map((p) => (
              <fieldset key={p.key} className={p.key === "tickets" ? "md:col-span-2" : ""}>
                <legend className="mb-1.5 text-xs font-semibold text-strong">{p.title}</legend>
                <table className="w-full">
                  <thead>
                    <tr className="text-xs text-faint">
                      <th className="pb-1 text-left font-medium">{p.name}</th>
                      <th className="w-24 pb-1 text-right font-medium">{p.price} (₹)</th>
                      <th className="w-24 pb-1 text-right font-medium">{p.sold}</th>
                      <th className="w-24 pb-1 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows[p.key].map((r, i) => (
                      <tr key={i}>
                        <td className="py-1 pr-2 text-sm text-body">
                          {r.added ? (
                            <span className="flex items-center gap-1">
                              <input aria-label={`${p.title}: ${p.name}`} value={r.name} maxLength={60} onChange={(e) => change(p.key, i, { name: e.target.value })} className={`${field} px-2 py-1.5`} />
                              <button type="button" aria-label="Remove this line" onClick={() => drop(p.key, i)} className="rounded px-1.5 text-faint hover:text-rose-600">×</button>
                            </span>
                          ) : (
                            <>
                              {r.name}
                              {r.slots ? <span className="block text-xs text-faint">{count(r.slots)} spaces</span> : null}
                            </>
                          )}
                        </td>
                        <td className="py-1 pr-2">
                          <input aria-label={`${r.name || p.name} ${p.price}`} inputMode="decimal" value={r.price} onChange={(e) => change(p.key, i, { price: e.target.value })} className={small} />
                        </td>
                        <td className="py-1 pr-2">
                          <input aria-label={`${r.name || p.name} ${p.sold}`} inputMode="numeric" value={r.sold} onChange={(e) => change(p.key, i, { sold: e.target.value })} className={small} />
                        </td>
                        <td className="py-1 text-right text-sm tabular-nums text-body">{rs(lineAmount(value(r.price), value(r.sold)))}</td>
                      </tr>
                    ))}
                    {!rows[p.key].length && (
                      <tr>
                        <td colSpan={4} className="py-1 text-sm text-faint">None at this theatre.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                <button type="button" onClick={() => add(p.key)} className="mt-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                  + Add a line
                </button>
              </fieldset>
            ))}
          </div>
          <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-sm text-faint">
            <span>
              <b className={`tabular-nums ${seats && audience > seats ? "text-rose-600" : "text-strong"}`}>{count(audience)}</b>
              {seats ? ` of ${count(seats)} seats` : " tickets"}
            </span>
            <span><b className="tabular-nums text-strong">{rs(totals.ticketTotal)}</b> gross</span>
            <span><b className="tabular-nums text-strong">{rs(totals.ticketGst)}</b> GST</span>
            <span><b className="tabular-nums text-strong">{rs(totals.income)}</b> collected in all</span>
          </p>
        </>
      ) : (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-faint">Why didn&apos;t it run?</span>
          <input autoFocus value={notRun} maxLength={200} onChange={(e) => setNotRun(e.target.value)} placeholder="Such as a power cut, or no audience" className={field} />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || (notRun !== null && !notRun.trim())} className={primary}>
          {notRun !== null ? "Save as didn't run" : entered ? "Save changes" : "Save show"}
        </button>
        <button type="button" onClick={notRun === null ? onCancel : () => setNotRun(null)} className={secondary}>
          {notRun === null ? "Cancel" : "Back to the figures"}
        </button>
        {notRun === null && (
          <button type="button" onClick={() => setNotRun("")} className={secondary}>It didn&apos;t run</button>
        )}
        {entered && (
          <button type="button" disabled={busy} onClick={onClear} className={`${danger} ml-auto`}>Clear this entry</button>
        )}
      </div>
    </form>
  );
}
