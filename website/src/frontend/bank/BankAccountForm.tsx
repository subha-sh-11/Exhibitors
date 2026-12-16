"use client";

import { useState } from "react";
import type { BankAccount } from "@/backend/bank";
import { api, messageOf } from "@/frontend/common/api";
import { indiaDay } from "@/frontend/common/format";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { BANK_TYPES, type BankType } from "@/shared/bank-kinds";

/** Adds an account, or changes one. */
export default function BankAccountForm({
  account,
  onSaved,
  onCancel,
}: {
  account?: BankAccount;
  onSaved: (a: BankAccount) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: account?.name ?? "",
    type: account?.type ?? ("current" as BankType),
    bank: account?.bank ?? "",
    number: account?.number ?? "",
    ifsc: account?.ifsc ?? "",
    holder: account?.holder ?? "",
    openingBalance: account ? String(account.openingBalance) : "",
    openingOn: account?.openingOn ?? indiaDay(),
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const cash = form.type === "cash";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const { account: saved } = await api<{ account: BankAccount }>(account ? `/api/bank/${account.id}` : "/api/bank", {
        method: account ? "PATCH" : "POST",
        body: cash ? { ...form, bank: "", number: "", ifsc: "", holder: "" } : form,
      });
      onSaved(saved);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Kind">
          <select className={field} value={form.type} onChange={(e) => set({ type: e.target.value as BankType })}>
            {Object.entries(BANK_TYPES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </Label>
        <Label text="Name it">
          <input className={field} value={form.name} maxLength={80} required autoFocus placeholder={cash ? "Office cash" : "HDFC current"} onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Opening balance ₹">
          <input
            className={`${field} text-right`}
            inputMode="decimal"
            value={form.openingBalance}
            placeholder="0"
            onChange={(e) => set({ openingBalance: e.target.value.replace(/[^\d.-]/g, "") })}
          />
        </Label>
        <Label text="At the start of">
          <input type="date" className={field} value={form.openingOn} max={indiaDay()} required onChange={(e) => set({ openingOn: e.target.value })} />
        </Label>
        {!cash && (
          <>
            <Label text="Bank">
              <input className={field} value={form.bank} maxLength={80} onChange={(e) => set({ bank: e.target.value })} />
            </Label>
            <Label text="Account number">
              <input className={field} value={form.number} maxLength={40} onChange={(e) => set({ number: e.target.value })} />
            </Label>
            <Label text="IFSC">
              <input className={`${field} uppercase`} value={form.ifsc} maxLength={11} onChange={(e) => set({ ifsc: e.target.value })} />
            </Label>
            <Label text="Account holder">
              <input className={field} value={form.holder} maxLength={120} onChange={(e) => set({ holder: e.target.value })} />
            </Label>
          </>
        )}
      </div>
      <p className="text-sm text-faint">
        {account
          ? "Changing the opening balance changes every balance after it."
          : "Enter what it held at the start of that day. Everything from that day on is added up from there."}{" "}
        For an overdrawn account, put a minus sign in front.
      </p>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : account ? "Save" : "Add account"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
