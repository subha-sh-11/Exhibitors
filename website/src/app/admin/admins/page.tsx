"use client";

import { useState } from "react";
import type { Admin } from "@/backend/admins";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { useWho } from "@/frontend/common/SignedIn";
import { card, danger, Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import AdminForm from "@/frontend/team/AdminForm";
import Avatar from "@/frontend/team/Avatar";
import { newPassword } from "@/frontend/team/new-password";
import RoleGuide from "@/frontend/team/RoleGuide";
import ShareSignIn, { adminMessage } from "@/frontend/team/ShareSignIn";

const seen = (iso: string | null) =>
  iso ? `Last signed in ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` : "Hasn't signed in yet";

/** The people who can do everything, besides the owner. */
export default function AdminsPage() {
  const me = useWho();
  const { data, error, load } = useApi<{ admins: Admin[] }>("/api/admins");
  // An admin's id, or "new".
  const [open, setOpen] = useState("");
  const [share, setShare] = useState<{ name: string; message: string } | null>(null);
  const [problem, setProblem] = useState("");

  async function act(work: () => Promise<unknown>) {
    setProblem("");
    try {
      await work();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }
  const openForm = (id: string) => {
    setShare(null);
    setOpen(id);
  };
  const shareWith = (a: Admin, password: string) => {
    setOpen("");
    setShare({ name: a.name || a.email, message: adminMessage(a, password) });
    document.querySelector("main")?.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-6">
      <PageHead title="Admins" actions={open !== "new" && <button onClick={() => openForm("new")} className={primary}>Add admin</button>}>
        An admin can do everything, on this website and in the phone app. Add one only for someone you trust with all of it.
      </PageHead>
      {(error || problem) && <Notice tone="error">{error || problem}</Notice>}
      {share && <ShareSignIn key={share.message} {...share} onDone={() => setShare(null)} />}
      {open === "new" && (
        <div className={`${card} p-5`}>
          <AdminForm onCancel={() => setOpen("")} onSaved={(a, password) => { load(); shareWith(a, password); }} />
        </div>
      )}

      <ul className="space-y-2">
        {data?.admins.map((a) =>
          open === a.id ? (
            <li key={a.id} className={`${card} p-4`}>
              <AdminForm admin={a} onCancel={() => setOpen("")} onSaved={() => { setOpen(""); load(); }} />
            </li>
          ) : (
            <li key={a.id} className={`${card} flex gap-3 px-4 py-3`}>
              <Avatar name={a.name || a.email} color="#64748b" size={38} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-strong">{a.name || a.email}</p>
                <p className="text-sm text-faint">{[a.email, a.phone, seen(a.lastSignIn)].filter(Boolean).join(", ")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={() => openForm(a.id)} className={secondary}>Edit</button>
                  {a.email !== me.email && (
                    <>
                      <button
                        onClick={() =>
                          confirm(`Set a new password for ${a.name || a.email}? They'll be signed out until they use it.`) &&
                          act(async () => {
                            const password = newPassword();
                            await api("/api/admins", { method: "PATCH", body: { id: a.id, password } });
                            shareWith(a, password);
                          })
                        }
                        className={secondary}
                      >
                        New password
                      </button>
                      <button
                        onClick={() =>
                          confirm(`Remove ${a.name || a.email}? They can't sign in any more. What they did stays on record.`) &&
                          act(async () => { await api(`/api/admins?id=${encodeURIComponent(a.id)}`, { method: "DELETE" }); await load(); })
                        }
                        className={danger}
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          )
        )}
        {data?.admins.length === 0 && (
          <li className={`${card} px-4 py-6 text-sm text-faint`}>The owner is the only admin so far.</li>
        )}
      </ul>

      <RoleGuide />
    </div>
  );
}
