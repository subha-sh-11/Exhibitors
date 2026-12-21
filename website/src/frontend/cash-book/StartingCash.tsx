"use client";

import { useState, type FormEvent } from "react";
import { api, messageOf } from "@/frontend/common/api";
import { rs } from "@/frontend/common/format";
import { card, field, Notice, primary, secondary } from "@/frontend/common/ui";

/** The cash that was already at the theatre when its book began, with a box to set it. */
export default function StartingCash({
  theatreId,
  start,
  locked,
  onSaved,
}: {
  theatreId: string;
  start: { amount: number; by: string };
  locked: boolean;
  onSaved: () => Promise<void>;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/cash-book/${theatreId}`, { method: "PUT", body: { startingCash: typed } });
      setTyped(null);
      await onSaved();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${card} px-4 py-3`}>
      <form onSubmit={save} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="min-w-0 flex-1 basis-72">
          <p className="font-semibold text-strong">Starting cash{typed === null && <span className="tabular-nums">: {rs(start.amount)}</span>}</p>
          <p className="text-xs text-faint">
            The cash already at the theatre before its first day here.
            {start.by ? ` Set by ${start.by}.` : " Not set yet."}
          </p>
        </div>
        {typed === null ? (
          !locked && (
            <button type="button" onClick={() => setTyped(start.amount ? String(start.amount) : "")} className={secondary}>
              {start.by ? "Change" : "Set starting cash"}
            </button>
          )
        ) : (
          <>
            <input
              autoFocus
              aria-label="Starting cash (₹)"
              inputMode="decimal"
              value={typed}
              placeholder="Such as 25000"
              onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, "").slice(0, 12))}
              className={`${field} !w-40 tabular-nums`}
            />
            <button type="submit" disabled={busy || !typed.trim()} className={primary}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" disabled={busy} onClick={() => { setTyped(null); setError(""); }} className={secondary}>Cancel</button>
          </>
        )}
      </form>
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </div>
  );
}
