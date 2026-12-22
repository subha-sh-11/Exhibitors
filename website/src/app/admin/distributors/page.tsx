"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Distributor } from "@/backend/distributors";
import { useApi } from "@/frontend/common/api";
import { DeletedList, useDeleting, type DeletedItem } from "@/frontend/common/Deleted";
import { card, danger, Notice, openLink, openRow, PageHead, primary, secondary, td, th } from "@/frontend/common/ui";
import DistributorForm, { deletingMeans } from "@/frontend/distributors/DistributorForm";

export default function DistributorsPage() {
  const router = useRouter();
  /** "new", or the id of the distributor being edited. */
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, load } = useApi<{ distributors: Distributor[]; deleted: DeletedItem[] }>("/api/distributors");
  const deleting = useDeleting("/api/distributors", load);
  const all = data?.distributors ?? [];
  const editing = all.find((d) => d.id === open);

  return (
    <div className="space-y-5">
      <PageHead title="Distributors" actions={open !== "new" && <button onClick={() => setOpen("new")} className={primary}>Add distributor</button>}>
        Who supplies your movies, and how to reach them.
      </PageHead>
      {open === "new" && (
        <div className={`${card} p-5`}>
          <DistributorForm onSaved={(d) => router.push(`/admin/distributors/${d.id}`)} onCancel={() => setOpen(null)} />
        </div>
      )}
      {editing && (
        <div className={`${card} p-5`}>
          <DistributorForm
            key={editing.id}
            distributor={editing}
            onSaved={() => {
              setOpen(null);
              load();
            }}
            onCancel={() => setOpen(null)}
          />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {deleting.notice}
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Distributor</th>
              <th className={th}>Phone</th>
              <th className={th}>GSTIN</th>
              <th className={th} aria-label="Edit or delete" />
            </tr>
          </thead>
          <tbody>
            {all.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-faint">{data ? "No distributors yet. Add the first one." : error ? "" : "Loading…"}</td>
              </tr>
            )}
            {all.map((d) => (
              <tr key={d.id} className={openRow}>
                <td className={td}>
                  <Link href={`/admin/distributors/${d.id}`} className={openLink}>{d.name}</Link>
                  {!d.active && <span className="ml-2 rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">Switched off</span>}
                  <div className="text-xs text-faint">{[d.area, d.contact].filter(Boolean).join(", ")}</div>
                </td>
                <td className={`${td} whitespace-nowrap`}>{d.phone || "—"}</td>
                <td className={`${td} whitespace-nowrap`}>{d.gstin || "—"}</td>
                <td className="whitespace-nowrap py-2 pr-4 text-right">
                  <span className="relative z-10 inline-flex gap-1">
                    <button
                      aria-label={`Edit ${d.name}`}
                      onClick={() => {
                        setOpen(d.id);
                        document.querySelector("main")?.scrollTo({ top: 0 });
                      }}
                      className={`${secondary} !px-2.5 !py-1.5`}
                    >
                      Edit
                    </button>
                    <button aria-label={`Delete ${d.name}`} disabled={deleting.busy} onClick={() => deleting.remove(d, deletingMeans)} className={`${danger} !px-2.5 !py-1.5`}>
                      Delete
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DeletedList title="Deleted distributors" items={data?.deleted ?? []} busy={deleting.busy} onBringBack={deleting.bringBack} />
    </div>
  );
}
