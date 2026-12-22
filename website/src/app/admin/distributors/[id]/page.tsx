"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import type { DistributorDetail } from "@/backend/distributors";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { useDeleting } from "@/frontend/common/Deleted";
import { card, danger, Notice, PageHead, secondary } from "@/frontend/common/ui";
import DistributorForm, { deletingMeans } from "@/frontend/distributors/DistributorForm";

/** One distributor: their details, to edit, switch off or delete. */
export default function DistributorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, load } = useApi<DistributorDetail>(`/api/distributors/${id}`);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");
  const deleting = useDeleting("/api/distributors", load);

  async function switchOver(active: boolean) {
    setProblem("");
    try {
      await api(`/api/distributors/${id}`, { method: "PATCH", body: { active } });
      await load();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-faint">Loading…</p>;
  const { distributor: d, log } = data;
  const details: [string, string][] = [
    ["Contact person", d.contact],
    ["Phone", d.phone],
    ["Email", d.email],
    ["Area", d.area],
    ["GSTIN", d.gstin],
    ["PAN", d.pan],
    ["Note", d.note],
  ];

  return (
    <div className="space-y-5">
      <Link href="/admin/distributors" className="text-sm font-medium text-brand-700 hover:underline">All distributors</Link>
      <PageHead
        title={d.name}
        actions={
          !d.removed && (
            <>
              <button onClick={() => setEditing((e) => !e)} className={secondary}>Edit</button>
              <button onClick={() => switchOver(!d.active)} className={secondary}>{d.active ? "Switch off" : "Switch on"}</button>
              <button
                onClick={async () => (await deleting.remove(d, deletingMeans)) && router.push("/admin/distributors")}
                disabled={deleting.busy}
                className={danger}
              >
                Delete
              </button>
            </>
          )
        }
      >
        {d.active ? "Supplies your movies." : "Switched off."}
      </PageHead>
      {problem && <Notice tone="error">{problem}</Notice>}
      {d.removed ? (
        <Notice tone="warn">
          This distributor is deleted.{" "}
          <button type="button" disabled={deleting.busy} onClick={() => deleting.bringBack(id)} className="font-semibold underline underline-offset-2">Bring back</button>
        </Notice>
      ) : (
        deleting.notice
      )}
      {editing ? (
        <div className={`${card} p-5`}>
          <DistributorForm distributor={d} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />
        </div>
      ) : (
        <dl className={`${card} grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-3`}>
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-medium text-faint">{label}</dt>
              <dd className="mt-0.5 text-sm text-strong">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}

      {log.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-strong">Changes</summary>
          <ul className="border-t border-line">
            {log.map((l) => (
              <li key={l.id} className="border-b border-line px-4 py-2 text-sm text-body last:border-0">
                {l.what}
                <div className="text-xs text-faint">
                  {new Date(l.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}, {l.who}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
