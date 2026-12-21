"use client";

import { useState } from "react";
import type { Manager } from "@/backend/managers";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf } from "@/frontend/common/api";
import Drawer, { Panel } from "@/frontend/common/Drawer";
import { danger, field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { MIN_PASSWORD } from "@/shared/sign-in";
import { newPassword } from "./new-password";
import TheatrePicker from "./TheatrePicker";

/** Adds a manager, or changes one: how they sign in to the phone app, and the theatres they enter shows for. */
export default function ManagerDrawer({
  manager,
  theatres,
  onClose,
  onSaved,
  onRemoved,
  onShare,
}: {
  manager: Manager | null;
  theatres: TheatreInfo[];
  onClose: () => void;
  /** password is the one just set, or empty. added is true for a new manager. */
  onSaved: (manager: Manager, password: string, added: boolean) => void;
  /** The page offers to undo it. */
  onRemoved: (manager: Manager) => void;
  onShare: (manager: Manager) => void;
}) {
  const [name, setName] = useState(manager?.name ?? "");
  const [phone, setPhone] = useState(manager?.phone ?? "");
  const [username, setUsername] = useState(manager?.username ?? "");
  const [password, setPassword] = useState(() => (manager ? "" : newPassword()));
  const [theatreIds, setTheatreIds] = useState<string[]>(manager?.theatreIds ?? []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const n = theatreIds.length;
  const user = username.trim();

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
      const sent = user ? password : "";
      const d = await api<{ manager: Manager }>(manager ? `/api/managers/${manager.id}` : "/api/managers", {
        method: manager ? "PATCH" : "POST",
        body: { name, phone, username, password: sent, theatreIds },
      });
      onSaved(d.manager, sent, !manager);
    });
  };
  const switchOver = () =>
    run(async () => {
      const d = await api<{ manager: Manager }>(`/api/managers/${manager!.id}`, { method: "PATCH", body: { active: !manager!.active } });
      onSaved(d.manager, "", false);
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="Username">
            <input className={field} value={username} maxLength={40} autoCapitalize="none" autoComplete="off" placeholder="Such as ravi" onChange={(e) => setUsername(e.target.value)} />
          </Label>
          <Label text={manager?.username ? "New password (empty keeps the old one)" : "Password"}>
            <input
              className={field}
              value={password}
              minLength={MIN_PASSWORD}
              required={!!user && !manager?.username}
              disabled={!user}
              autoComplete="off"
              onChange={(e) => setPassword(e.target.value)}
            />
          </Label>
        </div>
        <Label text={user ? "Mobile number (if you like)" : "Mobile number"}>
          <input type="tel" inputMode="tel" className={field} value={phone} maxLength={30} required={!user} onChange={(e) => setPhone(e.target.value)} />
        </Label>
        <p className="text-sm text-faint">
          They sign in to the phone app with the username and password. With no username, they use their mobile number and a code, once SMS is set up.
        </p>
      </form>
      <Panel title="Theatres" note="The manager enters their shows on the app">
        <TheatrePicker theatres={theatres} chosen={theatreIds} onChange={setTheatreIds} />
      </Panel>
      <p className="text-sm text-faint">They see only these theatres. A theatre can have more than one manager.</p>
      {manager && !manager.active && <Notice tone="warn">Switched off, so they can&apos;t sign in. Their theatres stay chosen.</Notice>}
    </Drawer>
  );
}
