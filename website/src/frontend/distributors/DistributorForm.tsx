"use client";

import { useState } from "react";
import type { Distributor } from "@/backend/distributors";
import { api, messageOf } from "@/frontend/common/api";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";

/** Adds a distributor, or changes one. */
export default function DistributorForm({
  distributor: d,
  onSaved,
  onCancel,
}: {
  distributor?: Distributor;
  onSaved: (d: Distributor) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: d?.name ?? "",
    contact: d?.contact ?? "",
    phone: d?.phone ?? "",
    email: d?.email ?? "",
    area: d?.area ?? "",
    gstin: d?.gstin ?? "",
    pan: d?.pan ?? "",
    note: d?.note ?? "",
  });
  const [national, setNational] = useState(d?.national ?? false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const input = (key: keyof typeof form, text: string, max: number, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Label text={text}>
      <input className={field} value={form[key]} maxLength={max} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} {...extra} />
    </Label>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const out = await api<{ distributor: Distributor }>(d ? `/api/distributors/${d.id}` : "/api/distributors", {
        method: d ? "PATCH" : "POST",
        body: { ...form, national },
      });
      onSaved(out.distributor);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {input("name", "Distributor's name", 120, { required: true, autoFocus: true })}
        {input("contact", "Contact person", 80)}
        {input("phone", "Phone", 30, { type: "tel" })}
        {input("email", "Email", 120, { type: "email" })}
        {input("area", "Area, such as Nizam", 80)}
        {input("gstin", "GSTIN", 20)}
        {input("pan", "PAN (filled from the GSTIN)", 20)}
        {input("note", "Note", 500)}
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-body">
        <input type="checkbox" className="accent-brand-600" checked={national} onChange={(e) => setNational(e.target.checked)} />
        A national distributor, releasing across India. Some rules on the Terms page are only for these.
      </label>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !form.name.trim()} className={primary}>{busy ? "Saving…" : d ? "Save distributor" : "Add distributor"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}

/** What deleting a distributor means, said before it's done. */
export const deletingMeans = "They leave the list. You can bring them back from Deleted distributors at the bottom of the page.";
