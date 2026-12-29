"use client";

import { useState } from "react";
import type { CanteenReport } from "@/backend/canteen/report";
import { api, messageOf } from "@/frontend/common/api";
import Drawer from "@/frontend/common/Drawer";
import { danger, field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { KINDS, UNITS, type Kind } from "@/shared/canteen";

type Item = CanteenReport["items"][number];

/** Adds something to a theatre's canteen list, or changes or removes it. */
export default function ItemDrawer({ theatreId, item, raw, onSaved, onClose }: { theatreId: string; item?: Item; raw: Item[]; onSaved: () => void; onClose: () => void }) {
  const [form, setForm] = useState({
    name: item?.name ?? "",
    unit: item?.unit ?? "pcs",
    price: item?.price ? String(item.price) : "",
    kind: (item?.kind ?? "stock") as Kind,
    madeFrom: item?.madeFrom ?? "",
    makes: item?.makes ? String(item.makes) : "",
  });
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  // What it is can only move between the two kinds that are sold.
  const kinds = KINDS.filter((k) => !item || (k.key === "raw") === (item.kind === "raw"));
  const from = raw.find((r) => r.itemId === form.madeFrom);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
      onSaved();
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  }
  const save = () =>
    run(() => api(item ? `/api/canteen/items/${item.itemId}` : "/api/canteen/items", { method: item ? "PUT" : "POST", body: { theatreId, ...form } }));

  return (
    <Drawer
      label={item ? `Change ${item.name}` : "Add an item"}
      eyebrow="Canteen item"
      title={item?.name ?? "Add an item"}
      onClose={onClose}
      footer={
        asking && item ? (
          <>
            <span className="text-sm text-body">It comes off the list. Days it was on still show it.</span>
            <button onClick={() => run(() => api(`/api/canteen/items/${item.itemId}`, { method: "DELETE", body: { theatreId } }))} disabled={busy} className={danger}>
              Yes, remove it
            </button>
            <button onClick={() => setAsking(false)} disabled={busy} className={secondary}>Keep it</button>
          </>
        ) : (
          <>
            <button onClick={save} disabled={busy || !form.name.trim() || (!!form.madeFrom && !Number(form.makes))} className={primary}>
              {busy ? "Saving…" : item ? "Save changes" : "Add item"}
            </button>
            <button onClick={onClose} disabled={busy} className={secondary}>Cancel</button>
            {item && <button onClick={() => setAsking(true)} disabled={busy} className={`${danger} ml-auto`}>Remove</button>}
          </>
        )
      }
    >
      <Label text="Name">
        <input autoFocus className={field} value={form.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder="Popcorn 60 g" />
      </Label>
      {kinds.length > 1 && (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-body">What is it?</legend>
          {kinds.map((k) => (
            <label key={k.key} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${form.kind === k.key ? "border-brand-600 bg-brand-50" : "border-line bg-surface"}`}>
              <input type="radio" name="kind" className="mt-1 accent-brand-600" checked={form.kind === k.key} onChange={() => set({ kind: k.key, ...(k.key === "raw" ? { madeFrom: "", makes: "" } : {}) })} />
              <span>
                <span className="block text-sm font-medium text-strong">{k.title}</span>
                <span className="block text-sm text-faint">{k.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Counted in">
          <select className={field} value={form.unit} onChange={(e) => set({ unit: e.target.value })}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </Label>
        {form.kind !== "raw" && (
          <Label text="Selling price for one ₹">
            <input className={field} inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" />
          </Label>
        )}
      </div>
      {form.kind !== "raw" && raw.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="Made from">
            <select className={field} value={form.madeFrom} onChange={(e) => set({ madeFrom: e.target.value, ...(e.target.value ? {} : { makes: "" }) })}>
              <option value="">Nothing on the list</option>
              {raw.map((r) => <option key={r.itemId} value={r.itemId}>{r.name}</option>)}
            </select>
          </Label>
          {from && (
            <Label text={`How many from one of ${from.name} (${from.unit})`}>
              <input className={field} inputMode="decimal" value={form.makes} onChange={(e) => set({ makes: e.target.value.replace(/[^\d.]/g, "") })} placeholder="8.5" />
            </Label>
          )}
        </div>
      )}
      {item && <p className="text-sm text-faint">A new price or recipe counts from the next day that&apos;s saved. Days already saved keep the ones they had.</p>}
      {problem && <Notice tone="error">{problem}</Notice>}
    </Drawer>
  );
}
