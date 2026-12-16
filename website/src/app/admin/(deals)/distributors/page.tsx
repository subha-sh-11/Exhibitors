"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DistributorRow } from "@/backend/distributors";
import { useApi } from "@/frontend/common/api";
import { count, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, Metric, Notice, openLink, openRow, PageHead, primary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import DistributorForm from "@/frontend/distributors/DistributorForm";
import { round2 } from "@/shared/money";

export default function DistributorsPage() {
  const router = useRouter();
  const runs = useCan("run");
  const [adding, setAdding] = useState(false);
  const { data, error } = useApi<{ distributors: DistributorRow[] }>("/api/distributors");
  const all = data?.distributors ?? [];
  const sum = (pick: (d: DistributorRow) => number) => round2(all.reduce((n, d) => n + pick(d), 0));

  return (
    <div className="space-y-5">
      <PageHead title="Distributors" actions={runs && !adding && <button onClick={() => setAdding(true)} className={primary}>Add distributor</button>}>
        Who supplies your movies, the film hire each has earned, and what you still have to pay.
      </PageHead>
      {adding && (
        <div className={`${card} p-5`}>
          <DistributorForm onSaved={(d) => router.push(`/admin/distributors/${d.id}`)} onCancel={() => setAdding(false)} />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {all.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Film hire with GST" value={rs(sum((d) => d.account.hire))} />
          <Metric label="Paid, with TDS" value={rs(sum((d) => d.account.paid + d.account.tds))} />
          <Metric label="Still to pay" value={rs(sum((d) => Math.max(0, d.account.balance)))} />
          <Metric label="Advances with distributors" value={rs(sum((d) => Math.max(0, -d.account.balance)))} />
        </div>
      )}
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[760px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Distributor</th>
              <th className={thRight}>Movies</th>
              <th className={thRight}>Bookings</th>
              <th className={thRight}>Film hire with GST</th>
              <th className={thRight}>Paid</th>
              <th className={thRight}>TDS</th>
              <th className={thRight}>Still to pay</th>
            </tr>
          </thead>
          <tbody>
            {all.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-faint">{data ? (runs ? "No distributors yet. Add the first one." : "No distributors yet. The manager adds them.") : error ? "" : "Loading…"}</td>
              </tr>
            )}
            {all.map((d) => (
              <tr key={d.id} className={openRow}>
                <td className={td}>
                  <Link href={`/admin/distributors/${d.id}`} className={openLink}>{d.name}</Link>
                  {!d.active && <span className="ml-2 rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">Switched off</span>}
                  <div className="text-xs text-faint">{[d.area, d.contact, d.phone].filter(Boolean).join(", ")}</div>
                </td>
                <td className={tdRight}>{count(d.movies)}</td>
                <td className={tdRight}>{count(d.bookings)}</td>
                <td className={tdRight}>{rs(d.account.hire)}</td>
                <td className={tdRight}>{rs(d.account.paid)}</td>
                <td className={tdRight}>{rs(d.account.tds)}</td>
                <td className={`${tdRight} font-semibold text-strong`}>
                  {d.account.balance < 0 ? `${rs(-d.account.balance)} advance` : rs(d.account.balance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
