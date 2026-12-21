"use client";

import { useState } from "react";
import type { Rep } from "@/backend/reps";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf } from "@/frontend/common/api";
import Drawer, { Panel } from "@/frontend/common/Drawer";
import { danger, field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import TheatrePicker from "./TheatrePicker";

/** Adds a theatre manager, or changes one, and chooses the theatres they enter shows for on the phone app. */
export default function ManagerDrawer({
  manager,
  theatres,
  onClose,
  onSaved,
  onRemoved,
  onShare,
}: {
  manager: Rep | null;
  theatres: TheatreInfo[];
  onClose: () => void;
  /** added is true for a new manager. */
  onSaved: (manager: Rep, added: boolean) => void;
  /** The page offers to undo it. */
  onRemoved: (manager: Rep) => void;
  onShare: (manager: Rep) => void;
}) {
  const [name, setName] = useState(manager?.name ?? "");
  const [phone, setPhone] = useState(manager?.phone ?? "");
  const [theatreIds, setTheatreIds] = useState<string[]>(manager?.theatreIds ?? []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const n = theatreIds.length;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  }
  const save = (e?: React.FormEvent) => {
    e?.preventDefault();
    return run(async () => {
      const d = await api<{ manager: Rep }>(manager ? `/api/managers/${manager.id}` : "/api/managers", {
        method: manager ? "PATCH" : "POST",
        body: { name, phone, theatreIds },
      });
      onSaved(d.manager, !manager);
    });
  };
  const switchOver = () =>
    run(async () => {
      const d = await api<{ manager: Rep }>(`/api/managers/${manager!.id}`, { method: "PATCH", body: { active: !manager!.active } });
      onSaved(d.manager, false);
    });
  const remove = () =>
    run(async () => {
      await api(`/api/managers/${manager!.id}`, { method: "DELETE" });
      onRemoved(manager!);
    });

  return (
    <Drawer
      label={manager ? `Edit ${manager.name}` : "Add manager"}
      eyebrow={manager ? (manager.active ? "Edit manager" : "Manager · switched off") : "New manager · phone app"}
      title={manager?.name ?? (name.trim() || "Add manager")}
      sub={`${n} ${n === 1 ? "theatre" : "theatres"}`}
      action={manager?.active ? <button type="button" onClick={() => onShare(manager)} className={secondary}>How to sign in</button> : undefined}
      onClose={onClose}
      footer={
        <>
          <button type="submit" form="manager-form" disabled={busy} className={primary}>{busy ? "Saving…" : manager ? "Save" : "Add manager"}</button>
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <span className="flex-1" />
          {manager && (
            <>
              <button type="button" disabled={busy} onClick={switchOver} className={secondary}>{manager.active ? "Switch off" : "Switch on"}</button>
              <button type="button" disabled={busy} onClick={remove} className={danger}>Remove manager</button>
            </>
          )}
        </>
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}
      <form id="manager-form" onSubmit={save} className="space-y-4">
        <Label text="Full name">
          <input className={field} value={name} maxLength={80} required autoFocus={!manager} onChange={(e) => setName(e.target.value)} />
        </Label>
        <Label text="Mobile number">
          <input type="tel" inputMode="tel" className={field} value={phone} maxLength={30} required placeholder="They will sign in with this, and a code" onChange={(e) => setPhone(e.target.value)} />
        </Label>
      </form>
      <Panel title="Theatres" note="The manager enters their shows on the app">
        <TheatrePicker theatres={theatres} chosen={theatreIds} onChange={setTheatreIds} />
      </Panel>
      <p className="text-sm text-faint">
        A theatre can have more than one manager. Each of them can enter its shows, and what they send comes to Shows.
      </p>
      {manager && !manager.active && <Notice tone="warn">Switched off, so they can&apos;t sign in. Their theatres stay chosen.</Notice>}    </Drawer>
  );
}
