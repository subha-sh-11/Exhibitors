"use client";

import { useState } from "react";
import type { CanteenReport } from "@/backend/canteen/report";
import { count, rs } from "@/frontend/common/format";
import { card, Segmented, td, tdRight, th, thRight } from "@/frontend/common/ui";
import ParkingSheet from "./ParkingSheet";
import { gridOf } from "@/shared/canteen-grid";
import { round2 } from "@/shared/money";

type Tab = "sale" | "received" | "wasted" | "left" | "parking";
const TABS: [Tab, string][] = [
  ["received", "Received"],
  ["sale", "Sale"],
  ["wasted", "Wasted and dumped"],
  ["left", "Closing stock"],
  ["parking", "Parking"],
];
const NOTES: Record<Tab, string> = {
  sale: "How many of each were sold. The total is each one times its price that day, and per head is that over the tickets sold.",
  received: "What came into the canteen each day.",
  wasted: "Fresh food that wasn't sold is dumped by itself. The rest is what the manager typed as wasted.",
  left: "What's left at the end of each day. Raw material goes down by itself as things made from it are sold. Red is less than there should be.",
  parking: "How many parked for each show, as the manager types it with the show. The admin sets the rates on the Theatres page.",
};

const show = (n: number) => (n ? n.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "–");
const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const pinned = "sticky left-0 z-10";

/** One theatre's canteen as its own Excel sheet has it: a row for each day, a column for each item. */
export default function CanteenSheet({ data }: { data: CanteenReport }) {
  const [tab, setTab] = useState<Tab>("sale");
  const rows = gridOf(data.items, data.days, data.audience);
  const numberOn = (itemId: string, r: (typeof rows)[number]) => {
    const d = r.days.get(itemId);
    if (tab === "left") return r.closing.get(itemId) ?? 0;
    return d ? (tab === "sale" ? d.sold : tab === "received" ? d.bought : d.wasted) : 0;
  };
  // Only items with something to show, so the sheet stays as narrow as it can.
  const items = data.items.filter((i) => !(tab === "sale" && i.kind === "raw") && !(tab === "left" && i.kind === "fresh") && rows.some((r) => numberOn(i.itemId, r)));
  const sales = round2(rows.reduce((n, r) => n + r.sales, 0));
  const audience = rows.reduce((n, r) => n + r.audience, 0);
  const salesWithAudience = rows.reduce((n, r) => n + (r.audience ? r.sales : 0), 0);

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-strong">Day by day</h2>
        <Segmented value={tab} options={TABS} onChange={setTab} />
      </div>
      <p className="text-xs text-faint">{NOTES[tab]}</p>
      <div className={`${card} max-h-[70vh] overflow-auto`}>
        {tab === "parking" ? (
          <ParkingSheet data={data} />
        ) : !rows.length || !items.length ? (
          <div className="px-4 py-8 text-center text-sm text-faint">{rows.length ? "Nothing here on these days." : "Nothing was saved on these days."}</div>
        ) : (
          <table className="w-full border-separate border-spacing-0">
            <thead className="sticky top-0 z-20">
              <tr>
                <th className={`${th} ${pinned} border-b border-line`}>Date</th>
                {tab === "sale" && (
                  <>
                    <th className={`${thRight} border-b border-line`}>Total</th>
                    <th className={`${thRight} border-b border-line`}>Audience</th>
                    <th className={`${thRight} whitespace-nowrap border-b border-r border-line`}>Per head</th>
                  </>
                )}
                {items.map((i) => (
                  <th key={i.itemId} className={`${thRight} min-w-24 border-b border-line align-bottom`}>
                    {i.name}
                    <div className="font-normal text-faint">{tab === "sale" ? (i.price ? rs(i.price) : "no price") : i.unit}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.date} className="group">
                  <td className={`${td} ${pinned} whitespace-nowrap border-b border-line bg-surface font-medium text-strong group-hover:bg-muted`}>{dayName(r.date)}</td>
                  {tab === "sale" && (
                    <>
                      <td className={`${tdRight} border-b border-line font-semibold !text-strong group-hover:bg-muted`}>{rs(r.sales)}</td>
                      <td className={`${tdRight} border-b border-line group-hover:bg-muted`}>{r.audience ? count(r.audience) : "–"}</td>
                      <td className={`${tdRight} border-b border-r border-line group-hover:bg-muted`}>{r.audience ? rs(round2(r.sales / r.audience)) : "–"}</td>
                    </>
                  )}
                  {items.map((i) => {
                    const n = numberOn(i.itemId, r);
                    const off = tab === "left" ? (r.days.get(i.itemId)?.difference ?? 0) : 0;
                    return (
                      <td key={i.itemId} className={`${tdRight} border-b border-line group-hover:bg-muted ${n < 0 || off < 0 ? "!text-rose-600" : n ? "" : "!text-faint"}`}>
                        {show(n)}
                        {off !== 0 && <div className="whitespace-nowrap text-xs">{off < 0 ? `${show(-off)} missing` : `${show(off)} extra`}</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            {tab !== "left" && (
              <tfoot className="sticky bottom-0 z-20">
                <tr>
                  <td className={`${td} ${pinned} border-t border-line bg-muted font-semibold !text-strong`}>Total</td>
                  {tab === "sale" && (
                    <>
                      <td className={`${tdRight} border-t border-line bg-muted font-semibold !text-strong`}>{rs(sales)}</td>
                      <td className={`${tdRight} border-t border-line bg-muted`}>{audience ? count(audience) : "–"}</td>
                      <td className={`${tdRight} border-r border-t border-line bg-muted`}>{audience ? rs(round2(salesWithAudience / audience)) : "–"}</td>
                    </>
                  )}
                  {items.map((i) => (
                    <td key={i.itemId} className={`${tdRight} border-t border-line bg-muted font-medium !text-strong`}>
                      {show(rows.reduce((n, r) => n + numberOn(i.itemId, r), 0))}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
    </section>
  );
}
