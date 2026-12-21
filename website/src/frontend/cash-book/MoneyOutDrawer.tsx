"use client";

import { useState, type FormEvent } from "react";
import type { MoneyOut } from "@/backend/cash-book/book";
import { api, messageOf } from "@/frontend/common/api";
import Drawer from "@/frontend/common/Drawer";
import { rs } from "@/frontend/common/format";
import { danger, field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { MONEY_OUT } from "@/shared/cash";

/** Adds money going out of a theatre, or corrects or removes one. */
export default function MoneyOutDrawer({
  theatre,
  entry,
  today,
  onClose,
  onSaved,
}: {
  theatre: { id: string; name: string };
  /** Null for a new one. */
  entry: MoneyOut | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [date, setDate] = useState(entry?.date ?? today);
  const [kind, setKind] = useState<string>(entry?.kind ?? "");
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/cash-book/${theatre.id}/money-out${entry ? `/${entry.id}` : ""}`;

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await work();
      onSaved(message);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(() => api(path, { method: entry ? "PUT" : "POST", body: { date, kind, amount, note } }), entry ? "Correction saved." : `${rs(Number(amount))} money out added.`);
  };
  const remove = () => {
    if (entry && confirm(`Remove ${rs(entry.amount)} for ${entry.title}?\n\nIt stays listed under Corrected or removed.`)) void run(() => api(path, { method: "DELETE" }), "Money out removed.");
  };

  return (
    <Drawer
      label={entry ? "Correct money out" : "Add money out"}
      eyebrow={theatre.name}
      title={entry ? "Correct money out" : "Add money out"}
      sub={entry ? `Entered by ${entry.enteredBy}` : "Cash that left the theatre"}
      onClose={onClose}
      footer={
        <>
          <button type="submit" form="money-out" disabled={busy || !kind || !Number(amount) || (kind === "other" && !note.trim())} className={primary}>
            {busy ? "Saving…" : entry ? "Save correction" : "Add money out"}
          </button>
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          {entry && <button type="button" disabled={busy} onClick={remove} className={`${danger} ml-auto`}>Remove</button>}
        </>
      }
    >
      <form id="money-out" onSubmit={save} className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <Label text="Amount (₹)">
            <input autoFocus inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Such as 1500" className={`${field} tabular-nums`} />
          </Label>
          <Label text="Date">
            <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className={field} />
          </Label>
        </div>
        <Label text="What it was for">
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
            <option value="">Choose one</option>
            {MONEY_OUT.map((k) => (
              <option key={k.key} value={k.key}>{k.title}</option>
            ))}
          </select>
        </Label>
        <Label text={kind === "other" ? "Note" : "Note (optional)"}>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Such as who it was paid to, or the bill number" className={field} />
        </Label>
      </form>
    </Drawer>
  );
}
