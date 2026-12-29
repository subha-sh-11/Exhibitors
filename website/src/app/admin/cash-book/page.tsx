"use client";

import Link from "next/link";
import { useState } from "react";
import type { CashBookRow } from "@/backend/cash-book/book";
import { useApi } from "@/frontend/common/api";
import { rs } from "@/frontend/common/format";
import { card, field, Metric, Notice, openLink, openRow, PageHead, quietZero, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { round2 } from "@/shared/money";
import { REGIONS } from "@/shared/regions";

/** Every theatre's cash today. Each one opens its own cash book. */
export default function CashBooksPage() {
  const [region, setRegion] = useState("");
  const { data, error, loading } = useApi<{ books: CashBookRow[] }>("/api/cash-book", 60_000);
  const books = (data?.books ?? []).filter((b) => !region || b.region === region);
  const total = (key: "opening" | "cashIn" | "moneyOut" | "closing") => rs(round2(books.reduce((n, b) => n + b[key], 0)));

  return (
    <div className="space-y-5">
      <PageHead title="Cash book">
        Every theatre has its own. Money in fills itself from the shows, money out is entered by the manager or by you, and what&apos;s left is the cash that
        should be at the theatre.
      </PageHead>
      {error && <Notice tone="error">{error}</Notice>}

      <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)} className={`${field} !w-auto`}>
        <option value="">All regions</option>
        {REGIONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>

      {books.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Opening cash today" value={total("opening")} hint="Yesterday's closing" />
          <Metric label="Cash in today" value={total("cashIn")} hint="From today's shows" />
          <Metric label="Money out today" value={total("moneyOut")} />
          <Metric main label="Cash now" value={total("closing")} />
        </div>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[860px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Theatre</th>
              <th className={thRight}>Opening cash</th>
              <th className={thRight}>Cash in today</th>
              <th className={thRight}>Money out today</th>
              <th className={thRight}>Cash now</th>
              <th className={thRight}>Paid online today</th>
              <th className={th}>Today</th>
            </tr>
          </thead>
          <tbody>
            {books.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-faint">
                  {loading && !data ? "Loading…" : region ? `No theatres in ${region} yet.` : "No theatres yet. Each one you add gets its own cash book."}
                </td>
              </tr>
            )}
            {books.map((b) => (
              <tr key={b.id} className={openRow}>
                <td className={td}>
                  <Link href={`/admin/cash-book/${b.id}`} className={openLink}>{b.name}</Link>
                  <div className="text-xs text-faint">{[...new Set([b.place, b.region].filter(Boolean))].join(", ")}</div>
                </td>
                <td className={`${tdRight} ${quietZero(b.opening)}`}>{rs(b.opening)}</td>
                <td className={`${tdRight} ${quietZero(b.cashIn)}`}>{rs(b.cashIn)}</td>
                <td className={`${tdRight} ${quietZero(b.moneyOut)}`}>{rs(b.moneyOut)}</td>
                <td className={`${tdRight} font-semibold ${b.closing < 0 ? "!text-rose-600" : "text-strong"}`}>{rs(b.closing)}</td>
                <td className={`${tdRight} ${quietZero(b.online)}`}>{rs(b.online)}</td>
                <td className={td}>{b.closedToday ? "Day closed" : <span className="text-faint">Still open</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
