"use client";

import { useMemo, useState } from "react";
import type { TermsPage } from "@/backend/sharing/store";
import { api, messageOf } from "@/frontend/common/api";
import { card, field, Notice, primary, secondary, Segmented, td, th } from "@/frontend/common/ui";
import { REGIONS } from "@/shared/regions";

// The rents the rules look at, laid out like the office's own sheet: a row for each screen, a column
// for each distributor, and one for a rent that's the same whoever the distributor is.

const ANY = "";
const keyOf = (screenId: string, distributorId: string) => `${screenId}|${distributorId}`;
const typed = (v: string) => v.replace(/[^\d.,]/g, "").slice(0, 14);
const shown = (n: number) => n.toLocaleString("en-IN");

export default function RentGrid({ data, reload }: { data: TermsPage; reload: () => void }) {
  const saved = useMemo(() => new Map(data.rents.map((r) => [keyOf(r.screenId, r.distributorId ?? ANY), r.amount])), [data.rents]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [region, setRegion] = useState<string>("all");
  /** Distributors given a column by hand, besides those that already have a rent. */
  const [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const columns = [ANY, ...data.distributors.filter((d) => added.includes(d.id) || data.rents.some((r) => r.distributorId === d.id)).map((d) => d.id)];
  const spare = data.distributors.filter((d) => !columns.includes(d.id));
  const rows = data.theatres
    .filter((t) => region === "all" || t.region === region)
    .flatMap((t) => t.screens.map((s) => ({ screenId: s.id, theatre: t.name, place: t.centre, screen: t.screens.length > 1 ? s.name : "" })));
  const valueOf = (key: string) => edits[key] ?? (saved.has(key) ? shown(saved.get(key)!) : "");
  const changed = Object.entries(edits).filter(([key, v]) => Number(v.replace(/,/g, "") || 0) !== (saved.get(key) ?? 0));

  /** A block copied from Excel fills the boxes across and down from the one it's pasted into. */
  function paste(e: React.ClipboardEvent, row: number, column: number) {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const next = { ...edits };
    text.replace(/\r/g, "").split("\n").forEach((line, i) => {
      if (!rows[row + i] || (!line.trim() && i > 0)) return;
      line.split("\t").forEach((cell, j) => {
        if (columns[column + j] !== undefined) next[keyOf(rows[row + i].screenId, columns[column + j])] = typed(cell.trim());
      });
    });
    setEdits(next);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const rents = changed.map(([key, amount]) => {
        const [screenId, distributorId] = key.split("|");
        return { screenId, distributorId: distributorId || null, amount };
      });
      await api("/api/terms/rents", { method: "PUT", body: { rents } });
      setEdits({});
      reload();
      setMessage({ tone: "ok", text: `Saved ${rents.length} ${rents.length === 1 ? "rent" : "rents"}. The reports use them from now on.` });
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-faint">
        The rent for one block of shows at each screen, usually 28. A rule that says &ldquo;the rent&rdquo; reads it from here. Type a rent under a
        distributor when it differs for them; otherwise the &ldquo;Any distributor&rdquo; rent is used. You can paste a block of cells copied from Excel.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={region} onChange={setRegion} options={[["all", "All areas"], ...REGIONS.map((r) => [r, r] as [string, string])]} />
        {spare.length > 0 && (
          <select
            className={`${field} !w-auto`}
            aria-label="Add a column for a distributor"
            value=""
            onChange={(e) => e.target.value && setAdded((a) => [...a, e.target.value])}
          >
            <option value="">+ A column for another distributor</option>
            {spare.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        )}
        <span className="ml-auto flex items-center gap-2">
          {changed.length > 0 && <button onClick={() => setEdits({})} className={secondary}>Undo changes</button>}
          <button onClick={save} disabled={busy || !changed.length} className={primary}>{busy ? "Saving…" : changed.length ? `Save ${changed.length} ${changed.length === 1 ? "change" : "changes"}` : "Save"}</button>
        </span>
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full">
          <thead>
            <tr className="border-b border-line">
              <th className={`${th} sticky left-0 z-10 min-w-[220px]`}>Theatre and screen</th>
              {columns.map((c) => (
                <th key={c} className={`${th} min-w-[120px] !text-right`}>{c === ANY ? "Any distributor" : data.distributors.find((d) => d.id === c)?.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.screenId} className="border-b border-line last:border-0">
                <td className={`${td} sticky left-0 z-10 bg-surface`}>
                  <span className="font-medium text-strong">{r.theatre}</span>
                  {r.screen && <span className="text-body">, {r.screen}</span>}
                  <div className="text-xs text-faint">{r.place}</div>
                </td>
                {columns.map((c, j) => {
                  const key = keyOf(r.screenId, c);
                  const dirty = changed.some(([k]) => k === key);
                  return (
                    <td key={c} className="px-1.5 py-1.5">
                      <input
                        className={`${field} text-right tabular-nums ${dirty ? "!border-amber-400 !bg-amber-50 dark:!bg-amber-500/10" : ""}`}
                        inputMode="decimal"
                        aria-label={`Rent at ${r.theatre}${r.screen ? `, ${r.screen}` : ""}, ${c === ANY ? "any distributor" : data.distributors.find((d) => d.id === c)?.name}`}
                        value={valueOf(key)}
                        onChange={(e) => setEdits((old) => ({ ...old, [key]: typed(e.target.value) }))}
                        onPaste={(e) => paste(e, i, j)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
