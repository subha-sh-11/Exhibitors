"use client";

import { useState } from "react";
import type { OfficeShow } from "@/backend/shows/office";
import { count, rs } from "@/frontend/common/format";
import { field, primary, secondary } from "@/frontend/common/ui";
import { lineAmount } from "@/shared/lines";
import { isWaiting } from "./status";

export type Decide = (action: "approve" | "send_back", ids: string[], note?: string) => void;

/** Everything one show sold and who entered it, with the buttons to approve it or send it back. */
export default function ShowDetails({ show: s, runs, busy, onDecide }: { show: OfficeShow; runs: boolean; busy: boolean; onDecide: Decide }) {
  const [note, setNote] = useState("");
  return (
    <>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Lines title="Tickets" rows={s.tickets.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
        <Lines title="Canteen" rows={s.canteen.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
        <Lines title="Parking" rows={s.parking.map((l) => ({ name: l.type, price: l.rate, sold: l.vehicles, spaces: l.slots }))} />
        <Lines title="Other income" rows={s.other.map((l) => ({ name: l.item, price: l.price, sold: l.qty }))} />
      </div>
      <p className="mt-4 text-xs text-faint">
        {s.enteredBy ? `Entered by ${s.enteredBy}` : ""}
        {s.enteredByPhone && (
          <>, <a href={`tel:${s.enteredByPhone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand-700 hover:underline">{s.enteredByPhone}</a></>
        )}
        {s.enteredBy ? "." : ""}
        {s.status === "APPROVED" && s.decidedBy ? ` Approved by ${s.decidedBy}.` : ""}
        {s.timeReason ? ` Start time moved: ${s.timeReason}.` : ""}
        {s.status === "SENT_BACK" && s.note ? ` Sent back${s.decidedBy ? ` by ${s.decidedBy}` : ""}: ${s.note}` : ""}
      </p>
      {runs && s.status !== "SENT_BACK" && (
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

function Lines({ title, rows }: { title: string; rows: { name: string; price: number | null; sold: number | null; spaces?: number | null }[] }) {
  const sold = rows.filter((r) => r.sold);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-strong">{title}</p>
      {!sold.length && <p className="text-sm text-faint">Nothing sold.</p>}
      {sold.map((r) => (
        <p key={r.name} className="flex justify-between gap-3 py-0.5 text-sm text-body">
          <span>
            {r.name}, {rs(r.price ?? 0)} × {count(r.sold ?? 0)}
            {r.spaces ? <span className="text-faint"> of {count(r.spaces)} spaces</span> : null}
          </span>
          <span className="tabular-nums text-strong">{rs(lineAmount(r.price, r.sold))}</span>
        </p>
      ))}
    </div>
  );
}
