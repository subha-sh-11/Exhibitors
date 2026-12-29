"use client";

import { useState } from "react";
import type { OfficeShow } from "@/backend/shows/office";
import { count, rs } from "@/frontend/common/format";
import { field, primary, secondary } from "@/frontend/common/ui";
import { CANTEEN_GST, gstIn, PARKING_GST } from "@/shared/gst";
import { AMOUNTS, lineAmount, ONLINE, VEHICLES } from "@/shared/lines";
import { round2 } from "@/shared/money";
import { isWaiting } from "./status";

export type Decide = (action: "approve" | "send_back", ids: string[], note?: string) => void;

/** Everything one show sold and who entered it, with the buttons to approve it or send it back. */
export default function ShowDetails({ show: s, busy, onDecide }: { show: OfficeShow; busy: boolean; onDecide: Decide }) {
  const [note, setNote] = useState("");
  const sold = s.tickets.filter((l) => l.qty);
  const gst = [
    ["tickets", s.ticketGst],
    [`canteen ${CANTEEN_GST}%`, gstIn(s.canteen, CANTEEN_GST)],
    [`parking ${PARKING_GST}%`, gstIn(s.parking, PARKING_GST)],
  ].filter(([, n]) => n) as [string, number][];
  return (
    <>
      {!s.reason && (
        <div className="max-w-sm text-sm">
          {sold.map((l) => (
            <Line key={l.item} name={`${l.item} tickets, ${rs(l.price ?? 0)} × ${count(l.qty ?? 0)}`} amount={lineAmount(l.price, l.qty)} />
          ))}
          {!sold.length && <Line name="Tickets" amount={0} />}
          {AMOUNTS.map((a) => <Line key={a.key} name={a.key === "parking" ? parkingName(s) : a.title} amount={s[a.key]} />)}
          <div className="mt-1 border-t border-line pt-1">
            {ONLINE.map((o) => (s.onlineBy[o.key] ? <Line key={o.key} name={o.title} amount={s.onlineBy[o.key]} /> : null))}
            <Line name="Paid online in all" amount={s.online} />
            <Line name="Cash" amount={round2(s.income - s.online)} />
          </div>
          {gst.length > 0 && (
            <p className="mt-1 text-xs text-faint">
              GST in this: {gst.map(([name, n]) => `${name} ${rs(n)}`).join(", ")}. Half is SGST and half CGST.
            </p>
          )}
        </div>
      )}
      <p className="mt-4 text-xs text-faint">
        {s.enteredBy ? `Entered by ${s.enteredBy}` : ""}
        {s.enteredByPhone && (
          <>, <a href={`tel:${s.enteredByPhone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand-700 hover:underline">{s.enteredByPhone}</a></>
        )}
        {s.enteredBy ? "." : ""}
        {s.status === "APPROVED" && s.decidedBy ? ` Approved by ${s.decidedBy}.` : ""}
        {s.is3d ? " A 3D show, so its tickets carry 18% GST." : ""}
        {s.timeReason ? ` Start time moved: ${s.timeReason}.` : ""}
        {s.status === "SENT_BACK" && s.note ? ` Sent back${s.decidedBy ? ` by ${s.decidedBy}` : ""}: ${s.note}` : ""}
      </p>
      {s.status !== "SENT_BACK" && (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onDecide("send_back", [s.id], note);
          }}
        >
          {isWaiting(s) && (
            <button type="button" disabled={busy} onClick={() => onDecide("approve", [s.id])} className={primary}>Approve</button>
          )}
          <input
            aria-label="What should be corrected"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder={`What should ${s.enteredBy || "they"} correct?`}
            className={`${field} max-w-sm`}
          />
          <button type="submit" disabled={busy || !note.trim()} className={secondary}>Send back</button>
        </form>
      )}
    </>
  );
}

/** Parking, with what parked: "Parking, 4 cars, 118 bikes". */
const parkingName = (s: OfficeShow) =>
  ["Parking", ...VEHICLES.flatMap((v) => s.vehicles.filter((l) => l.key === v.key).map((l) => `${count(l.qty)} ${v.title.toLowerCase()}`))].join(", ");

const Line = ({ name, amount }: { name: string; amount: number }) => (
  <p className="flex justify-between gap-3 py-0.5 text-body">
    {name} <span className="tabular-nums text-strong">{rs(amount)}</span>
  </p>
);
