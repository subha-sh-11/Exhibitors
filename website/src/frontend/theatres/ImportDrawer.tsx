"use client";

import { useState } from "react";
import type { ImportCheck } from "@/backend/theatres";
import { api, messageOf } from "@/frontend/common/api";
import Drawer, { Panel } from "@/frontend/common/Drawer";
import { count } from "@/frontend/common/format";
import { REGIONS } from "@/shared/regions";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";

/** Adds theatres from the distributors' centres list. It shows what it would add before adding anything. */
export default function ImportDrawer({ onClose, onAdded }: { onClose: () => void; onAdded: () => Promise<unknown> }) {
  const [file, setFile] = useState<File | null>(null);
  const [firstDistrict, setFirstDistrict] = useState("Hyderabad");
  const [region, setRegion] = useState<string>(REGIONS[0]);
  const [sheet, setSheet] = useState("");
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function send(save: boolean) {
    if (!file) return;
    setBusy(true);
    setProblem("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("firstDistrict", firstDistrict);
      body.set("region", region);
      body.set("sheet", sheet);
      if (save) body.set("save", "1");
      const result = await api<ImportCheck>("/api/theatres/import", { method: "POST", body });
      setCheck(result);
      if (save) await onAdded();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  const changed = () => {
    setCheck(null);
    setProblem("");
  };

  const kinds = (c: ImportCheck) => {
    const m = c.added.filter((t) => t.type === "multiplex").length;
    return `${count(m)} ${m === 1 ? "multiplex" : "multiplexes"}, ${count(c.added.length - m)} single screen${c.added.length - m === 1 ? "" : "s"}`;
  };

  return (
    <Drawer
      label="Import theatres from Excel"
      eyebrow="Import from Excel"
      title="Theatres from the centres list"
      sub="Screens, seats, classes and ticket rates for each theatre"
      onClose={onClose}
      footer={
        check?.saved || (check && !check.added.length) ? (
          <button type="button" onClick={onClose} className={primary}>Done</button>
        ) : (
          <>
            {check && check.added.length > 0 ? (
              <button type="button" disabled={busy} onClick={() => send(true)} className={primary}>
                {busy ? "Adding…" : `Add ${count(check.added.length)} ${check.added.length === 1 ? "theatre" : "theatres"}`}
              </button>
            ) : (
              <button type="button" disabled={busy || !file || !!check} onClick={() => send(false)} className={primary}>
                {busy ? "Reading…" : "Check the file"}
              </button>
            )}
            <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          </>
        )
      }
    >
      <Panel title="The file" note=".xls or .xlsx">
        <div className="space-y-3">
          <input
            type="file"
            aria-label="Excel file"
            accept=".xls,.xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setSheet("");
              changed();
            }}
            className="block w-full text-sm text-body file:mr-3 file:rounded-md file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-body hover:file:bg-chip"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Region">
              <select className={field} value={region} onChange={(e) => { setRegion(e.target.value); changed(); }}>
                {REGIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Label>
            <Label text="District before the first DIST row">
              <input className={field} value={firstDistrict} maxLength={80} onChange={(e) => { setFirstDistrict(e.target.value); changed(); }} />
            </Label>
            {check && check.sheets.length > 1 && (
              <Label text="Sheet">
                <select className={field} value={sheet || check.sheet} onChange={(e) => { setSheet(e.target.value); changed(); }}>
                  {check.sheets.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Label>
            )}
          </div>
          <p className="text-xs text-faint">
            The newest sheet is read unless you choose another. A theatre already here, by name and place, is left as it is, so the same file can be imported again safely.
          </p>
        </div>
      </Panel>

      {problem && <Notice tone="error">{problem}</Notice>}

      {check && (
        <Panel title={check.saved ? "Added" : "What it would add"} note={`The "${check.sheet}" sheet: ${count(check.found)} theatres`}>
          <div className="space-y-3 text-sm">
            {check.saved ? (
              <Notice tone="ok">Added {count(check.added.length)} theatres ({kinds(check)}). They&apos;re in the list now.</Notice>
            ) : check.added.length ? (
              <p className="text-body">
                <b className="text-strong">{count(check.added.length)} new theatres</b> ({kinds(check)}).
              </p>
            ) : (
              <p className="text-body">Nothing new: every theatre in this sheet is here already.</p>
            )}
            {check.already > 0 && <p className="text-faint">{count(check.already)} already here, so left as they are.</p>}
            {check.duplicates.length > 0 && (
              <div>
                <p className="font-medium text-strong">In the file twice, so added once</p>
                <ul className="mt-1 list-disc pl-5 text-body">
                  {check.duplicates.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
            {check.warnings.length > 0 && (
              <div>
                <p className="font-medium text-strong">Check these</p>
                <ul className="mt-1 list-disc pl-5 text-body">
                  {check.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            {!check.saved && check.added.length > 0 && (
              <p className="text-xs text-faint">The file has rates but no class names, so they&apos;re named Recliner and Classic at a multiplex, and Balcony, First class and Second class at a single screen. You can rename them on each theatre.</p>
            )}
          </div>
        </Panel>
      )}
    </Drawer>
  );
}
