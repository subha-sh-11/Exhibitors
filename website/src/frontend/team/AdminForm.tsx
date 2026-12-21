"use client";

import { useState } from "react";
import type { Admin } from "@/backend/admins";
import { api, messageOf } from "@/frontend/common/api";
import { field, Label, Notice, primary, secondary } from "@/frontend/common/ui";
import { MIN_PASSWORD, officeEmail } from "@/shared/sign-in";
import { newPassword } from "./new-password";

/** Adds another admin, or changes one's name and phone. */
export default function AdminForm({
  admin,
  onSaved,
  onCancel,
}: {
  admin?: Admin;
  /** password is set for a new admin only. */
  onSaved: (a: Admin, password: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => ({ name: admin?.name ?? "", phone: admin?.phone ?? "", username: "", password: admin ? "" : newPassword() }));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const shared = { name: form.name, phone: form.phone };
      const d = await api<{ admin: Admin }>("/api/admins", {
        method: admin ? "PATCH" : "POST",
        body: admin ? { id: admin.id, ...shared } : { ...shared, email: officeEmail(form.username), password: form.password },
      });
      onSaved(d.admin, form.password);
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Name">
          <input className={field} value={form.name} maxLength={80} required autoFocus onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <Label text="Phone number (if you like)">
          <input type="tel" className={field} value={form.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} />
        </Label>
        {!admin && (
          <>
            <Label text="Username or email">
              <input className={field} value={form.username} maxLength={120} required autoCapitalize="none" autoComplete="off" onChange={(e) => set({ username: e.target.value })} />
            </Label>
            <Label text="Password (change it if you like)">
              <input className={field} value={form.password} minLength={MIN_PASSWORD} required autoComplete="off" onChange={(e) => set({ password: e.target.value })} />
            </Label>
          </>
        )}
      </div>
      {!admin && <p className="text-sm text-body">They&apos;ll be able to do everything you can, on this website and in the phone app.</p>}
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : admin ? "Save changes" : "Add admin"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
