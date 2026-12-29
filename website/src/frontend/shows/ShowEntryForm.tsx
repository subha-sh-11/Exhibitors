"use client";

import { useState, type FormEvent } from "react";
import { count, rs } from "@/frontend/common/format";
import { danger, field, primary, secondary } from "@/frontend/common/ui";
import { AMOUNTS, lineAmount, ONLINE, parkingOf, ratesFor, showTotals, ticketsSold, VEHICLES, type OnlineBy, type OnlineKey, type ParkingRates, type ShowSales, type VehicleKey } from "@/shared/lines";
import { round2 } from "@/shared/money";

// What one show sold, typed in by the admin the way a manager sends it from the phone. Only here
// can a show's ticket prices be changed.

type Row = { name: string; price: string; sold: string; added: boolean };
type Amounts = Record<(typeof AMOUNTS)[number]["key"], string>;

const TOTALS = AMOUNTS.filter((a) => a.key !== "parking");

const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
const value = (s: string) => (s.trim() === "" ? null : Number(s));
const digits = (s: string) => s.replace(/\D/g, "");

export default function ShowEntryForm({
  initial,
  seats,
  rates: usualRates,
  busy,
  entered,
  onSave,
  onDidNotRun,
  onClear,
  onCancel,
}: {
  initial: ShowSales;
  seats: number;
  /** What parking costs at this theatre. */
  rates: ParkingRates;
  busy: boolean;
  /** Already sent, so it can be cleared. */
  entered: boolean;
  onSave: (sales: ShowSales) => void;
  onDidNotRun: (reason: string) => void;
  onClear: () => void;
  onCancel: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => initial.tickets.map((l) => ({ name: l.item, price: text(l.price), sold: text(l.qty), added: false })));
  const [amounts, setAmounts] = useState<Amounts>(() => ({
    canteen: entered ? text(initial.canteen) : "",
    parking: entered ? text(initial.parking) : "",
    other: entered ? text(initial.other) : "",
  }));
  const rates = ratesFor(usualRates, initial.vehicles);
  const [parked, setParked] = useState(
    () => Object.fromEntries(VEHICLES.map((v) => [v.key, text(initial.vehicles.find((l) => l.key === v.key)?.qty)])) as Record<VehicleKey, string>
  );
  const vehicles = VEHICLES.flatMap((v) => (Number(parked[v.key]) ? [{ key: v.key, rate: rates[v.key], qty: Number(parked[v.key]) }] : []));
  // A show from before vehicles were counted keeps its one total until some are typed.
  const counted = VEHICLES.some((v) => parked[v.key] !== "");
  const parking = counted ? parkingOf(vehicles) : initial.vehicles.length ? 0 : Number(amounts.parking);
  const [online, setOnline] = useState(
    () => Object.fromEntries(ONLINE.map((o) => [o.key, entered && initial.onlineBy[o.key] ? text(initial.onlineBy[o.key]) : ""])) as Record<OnlineKey, string>
  );
  const onlineBy = Object.fromEntries(ONLINE.map((o) => [o.key, Number(online[o.key])])) as OnlineBy;
  const [is3d, setIs3d] = useState(initial.is3d);
  const [notRun, setNotRun] = useState<string | null>(null);
  const sales: ShowSales = {
    tickets: rows.map((r) => ({ item: r.name.trim(), price: value(r.price), qty: value(r.sold) })),
    canteen: Number(amounts.canteen),
    parking,
    vehicles,
    other: Number(amounts.other),
    online: ONLINE.reduce((n, o) => n + onlineBy[o.key], 0),
    onlineBy,
    is3d,
    mc: initial.mc,
  };
  const totals = showTotals(sales);
  const audience = ticketsSold(sales.tickets);
  const change = (i: number, part: Partial<Row>) => setRows((all) => all.map((row, j) => (j === i ? { ...row, ...part } : row)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (notRun !== null) onDidNotRun(notRun.trim());
    else onSave(sales);
  };

  const small = `${field} px-2 py-1.5 text-right tabular-nums`;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-canvas p-4">
      {notRun === null ? (
        <>
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-strong">Tickets</legend>
            <table className="w-full">
              <thead>
                <tr className="text-xs text-faint">
                  <th className="pb-1 text-left font-medium">Class</th>
                  <th className="w-24 pb-1 text-right font-medium">Price (₹)</th>
                  <th className="w-24 pb-1 text-right font-medium">Sold</th>
                  <th className="w-24 pb-1 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-2 text-sm text-body">
                      {r.added ? (
                        <span className="flex items-center gap-1">
                          <input aria-label="Seat class" value={r.name} maxLength={60} onChange={(e) => change(i, { name: e.target.value })} className={`${field} px-2 py-1.5`} />
                          <button type="button" aria-label="Remove this class" onClick={() => setRows((all) => all.filter((_, j) => j !== i))} className="rounded px-1.5 text-faint hover:text-rose-600">×</button>
                        </span>
                      ) : (
                        r.name
                      )}
                    </td>
                    <td className="py-1 pr-2">
                      <input aria-label={`${r.name || "Class"} price`} inputMode="decimal" value={r.price} onChange={(e) => change(i, { price: e.target.value.replace(/[^\d.]/g, "") })} className={small} />
                    </td>
                    <td className="py-1 pr-2">
                      <input aria-label={`${r.name || "Class"} sold`} inputMode="numeric" value={r.sold} onChange={(e) => change(i, { sold: digits(e.target.value) })} className={small} />
                    </td>
                    <td className="py-1 text-right text-sm tabular-nums text-body">{rs(lineAmount(value(r.price), value(r.sold)))}</td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={4} className="py-1 text-sm text-faint">No seat classes at this theatre yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
            <button type="button" onClick={() => setRows((all) => [...all, { name: "", price: "", sold: "", added: true }])} className="mt-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
              + Add a class
            </button>
          </fieldset>
          <label className="flex items-center gap-2 text-sm text-body">
            <input type="checkbox" checked={is3d} onChange={(e) => setIs3d(e.target.checked)} className="h-4 w-4 accent-brand-600" />
            3D show <span className="text-xs text-faint">GST is 18% on all its tickets</span>
          </label>
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-strong">
              Parking <span className="tabular-nums">{rs(parking)}</span>
              {!counted && parking > 0 && <span className="font-normal text-faint"> Entered as one total. Type the vehicles to replace it.</span>}
            </legend>
            <div className="grid grid-cols-4 gap-3">
              {VEHICLES.map((v) => (
                <label key={v.key} className="block">
                  <span className="mb-1 block text-xs font-medium text-body">{v.title} × {rs(rates[v.key])}</span>
                  <input inputMode="numeric" value={parked[v.key]} placeholder="0" onChange={(e) => setParked((x) => ({ ...x, [v.key]: digits(e.target.value) }))} className={small} />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            {TOTALS.map((a) => (
              <label key={a.key} className="block">
                <span className="mb-1 block text-xs font-semibold text-strong">{a.title} (₹)</span>
                <input inputMode="numeric" value={amounts[a.key]} placeholder="0" onChange={(e) => setAmounts((x) => ({ ...x, [a.key]: digits(e.target.value) }))} className={small} />
              </label>
            ))}
          </div>
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-strong">
              Paid online <span className="font-normal text-faint">Of everything above, what didn&apos;t come as cash.</span>
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {ONLINE.map((o) => (
                <label key={o.key} className="block">
                  <span className="mb-1 block text-xs font-medium text-body">{o.title} (₹)</span>
                  <input inputMode="numeric" value={online[o.key]} placeholder="0" onChange={(e) => setOnline((x) => ({ ...x, [o.key]: digits(e.target.value) }))} className={small} />
                </label>
              ))}
            </div>
          </fieldset>
          <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-sm text-faint">
            <span>
              <b className={`tabular-nums ${seats && audience > seats ? "text-rose-600" : "text-strong"}`}>{count(audience)}</b>
              {seats ? ` of ${count(seats)} seats` : " tickets"}
            </span>
            <span><b className="tabular-nums text-strong">{rs(totals.ticketTotal)}</b> gross</span>
            <span><b className="tabular-nums text-strong">{rs(totals.ticketGst)}</b> GST</span>
            <span><b className="tabular-nums text-strong">{rs(totals.income)}</b> collected in all</span>
            <span><b className={`tabular-nums ${sales.online > totals.income ? "text-rose-600" : "text-strong"}`}>{rs(round2(totals.income - sales.online))}</b> in cash</span>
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
