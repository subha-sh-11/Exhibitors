"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AccountRow } from "@/backend/bank";
import BankAccountForm from "@/frontend/bank/BankAccountForm";
import { useApi } from "@/frontend/common/api";
import { rs } from "@/frontend/common/format";
import { card, Metric, Notice, openLink, openRow, PageHead, primary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { BANK_TYPES } from "@/shared/bank-kinds";
import { round2 } from "@/shared/money";

export default function BankPage() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const { data, error, loading } = useApi<{ accounts: AccountRow[] }>("/api/bank", 60_000);
  const accounts = data?.accounts ?? [];
  const total = (key: keyof AccountRow["today"]) => round2(accounts.reduce((n, a) => n + a.today[key], 0));

  return (
    <div className="space-y-5">
      <PageHead title="Bank" actions={!adding && <button onClick={() => setAdding(true)} className={primary}>Add account</button>}>
        Each account&apos;s opening and closing balance. Show collections and distributor payments come in by themselves.
      </PageHead>
      {adding && (
        <div className={`${card} p-5`}>
          <BankAccountForm onSaved={(a) => router.push(`/admin/bank/${a.id}`)} onCancel={() => setAdding(false)} />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      {accounts.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Opening today" value={rs(total("opening"))} />
          <Metric label="Money in today" value={rs(total("moneyIn"))} />
          <Metric label="Money out today" value={rs(total("moneyOut"))} />
          <Metric label="Balance now" value={rs(total("closing"))} hint="Across every account" />
        </div>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[820px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Account</th>
              <th className={th}>Collections from</th>
              <th className={thRight}>Opening today</th>
              <th className={thRight}>Money in</th>
              <th className={thRight}>Money out</th>
              <th className={thRight}>Balance now</th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-faint">
                  {loading ? "Loading…" : "No accounts yet. Add your bank account, and one for cash in hand if you keep cash."}
                </td>
              </tr>
            )}
            {accounts.map((a) => (
              <tr key={a.id} className={`${openRow} ${a.active ? "" : "opacity-60"}`}>
                <td className={td}>
                  <Link href={`/admin/bank/${a.id}`} className={openLink}>{a.name}</Link>
                  <div className="text-xs text-faint">
                    {[BANK_TYPES[a.type], a.bank, a.number && `ending ${a.number.slice(-4)}`, !a.active && "switched off"].filter(Boolean).join(", ")}
                  </div>
                </td>
                <td className={td}>{a.theatres.join(", ")}</td>
                <td className={tdRight}>{rs(a.today.opening)}</td>
                <td className={tdRight}>{a.today.moneyIn ? rs(a.today.moneyIn) : ""}</td>
                <td className={tdRight}>{a.today.moneyOut ? rs(a.today.moneyOut) : ""}</td>
                <td className={`${tdRight} font-semibold text-strong`}>{rs(a.today.closing)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
