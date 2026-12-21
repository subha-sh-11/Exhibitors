"use client";

import { useEffect, useState } from "react";
import type { Contact } from "@/backend/admins";
import { api, messageOf } from "@/frontend/common/api";
import { card, field, Label, Notice, secondary } from "@/frontend/common/ui";

/** The number in every manager's app, for when they're stuck. */
export default function HelpContact({ contact, onSaved }: { contact: Contact | null; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "" });
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => setForm({ name: contact?.name ?? "", phone: contact?.phone ?? "" }), [contact?.name, contact?.phone]);
  const same = form.name === (contact?.name ?? "") && form.phone === (contact?.phone ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/managers/contact", { method: "PUT", body: form });
      setState({ tone: "ok", text: "Saved. It's in every manager's app." });
      onSaved();
    } catch (err) {
      setState({ tone: "error", text: messageOf(err) });
    }
  }

  return (
    <form id="contact" onSubmit={save} className={`${card} space-y-3 px-5 py-4`}>
      <div>
        <p className="text-sm font-medium text-strong">Who managers call for help</p>
        <p className="text-sm text-faint">Their app shows this name and number, with a button to call.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Label text="Name">
          <input className={field} value={form.name} maxLength={80} onChange={(e) => { setState(null); setForm({ ...form, name: e.target.value }); }} />
        </Label>
        <Label text="Phone number">
          <input type="tel" className={field} value={form.phone} maxLength={30} required onChange={(e) => { setState(null); setForm({ ...form, phone: e.target.value }); }} />
        </Label>
        <button type="submit" disabled={same} className={secondary}>Save</button>
      </div>
      {state && <Notice tone={state.tone}>{state.text}</Notice>}
    </form>
  );
}
