"use client";

import { useState } from "react";
import type { Person } from "@/backend/people";
import { api, messageOf } from "@/frontend/common/api";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { OFFICE_ROLES, ROLES, type AnyRole, type OfficeRole } from "@/shared/roles";

const DOMAIN = "@svf.in"; // added when only a username is typed

/** A password that's easy to read out: no 0, O, 1, l or I. */
export function newPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint32Array(10))].map((n) => letters[n % letters.length]).join("");
}

/** The roles as cards, each saying what the person will do. */
export function RolePicker<R extends AnyRole>({ value, roles, onChange }: { value: R | null; roles: R[]; onChange: (r: R) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-strong">What will they do?</legend>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => (
          <label
            key={r}
            className={`flex cursor-pointer gap-3 rounded-lg border px-4 py-3 ${value === r ? "border-brand-600 bg-brand-600/5" : "border-line hover:bg-muted"}`}
          >
            <input type="radio" name="role" className="mt-1 h-4 w-4 shrink-0 accent-brand-600" checked={value === r} onChange={() => onChange(r)} />
            <span className="text-sm">
              <b className="block font-semibold text-strong">{ROLES[r].name}</b>
              <span className="block text-faint">{ROLES[r].who}</span>
              <span className="mt-1 block text-body">{ROLES[r].job}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Adds a person who signs in to the website, or changes one. role is the one chosen before this opens. */
export default function PersonForm({
  person,
  role: chosen,
  self,
  onSaved,
  onCancel,
}: {
  person?: Person;
  role?: OfficeRole;
  /** They're changing their own details, so not their own role. */
  self?: boolean;
  /** password is set for a new person only. */
  onSaved: (p: Person, password: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => ({ name: person?.name ?? "", phone: person?.phone ?? "", username: "", password: person ? "" : newPassword() }));
  const [ownRole, setOwnRole] = useState<OfficeRole>(person?.role ?? "viewer");
  const role = person ? ownRole : (chosen ?? "viewer");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const typed = form.username.trim().toLowerCase().replace(/\s+/g, "");
  const email = typed && !typed.includes("@") ? typed + DOMAIN : typed;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const shared = { name: form.name, phone: form.phone, role };
      const d = await api<{ person: Person }>("/api/users", {
        method: person ? "PATCH" : "POST",
        body: person ? { id: person.id, ...shared } : { ...shared, email, password: form.password },
      });
      onSaved(d.person, form.password);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {person && !self && <RolePicker value={ownRole} roles={OFFICE_ROLES} onChange={setOwnRole} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Name">
          <input className={field} value={form.name} maxLength={80} required autoFocus onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Phone number (if you like)">
          <input type="tel" className={field} value={form.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} />
        </Label>
        {!person && (
          <>
            <Label text="Username or email">
              <input className={field} value={form.username} maxLength={120} required autoCapitalize="none" autoComplete="off" onChange={(e) => set({ username: e.target.value })} />
            </Label>
            <Label text="Password (change it if you like)">
              <input className={field} value={form.password} minLength={8} required autoComplete="off" onChange={(e) => set({ password: e.target.value })} />
            </Label>
          </>
        )}
      </div>
      {!person && email && <p className="text-sm text-body">They&apos;ll sign in as <b className="font-semibold text-strong">{email}</b>.</p>}
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : person ? "Save changes" : `Add ${ROLES[role].name.toLowerCase()}`}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
