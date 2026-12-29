"use client";

import { useState } from "react";
import type { TermsPage, Tried } from "@/backend/sharing/store";
import { api, messageOf } from "@/frontend/common/api";
import { rs } from "@/frontend/common/format";
import { card, cardHead, field, Label, Notice, primary } from "@/frontend/common/ui";
import { tidy } from "@/shared/terms";

/** Works a made-up week or block through the rules, to check them before trusting them. */
export default function TryIt({ data }: { data: TermsPage }) {
  const screens = data.theatres.flatMap((t) => t.screens.map((s) => ({ id: s.id, label: [t.name, t.screens.length > 1 ? s.name : "", t.centre].filter(Boolean).join(", ") })));
  const [form, setForm] = useState({ movieId: data.movies[0]?.id ?? "", screenId: screens[0]?.id ?? "", period: "1", net: "" });
  const [answer, setAnswer] = useState<Tried | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setAnswer(null);
  };

  async function work(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      setAnswer(await api<Tried>("/api/terms/try", { method: "POST", body: { ...form, period: Number(form.period) } }));
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (!data.movies.length) return <Notice tone="warn">Add a movie first, then try the rules on it here.</Notice>;
  const lines: [string, string][] = answer
    ? [
        ["Distributor", answer.distributor || "None set for this movie in this area"],
        ["Rule used", answer.rule || "None fits"],
        ["Counted as", answer.period ? `${answer.period}${answer.shows > 1 ? `, ${answer.shows} shows` : ""}` : "—"],
        ["Net", rs(answer.net)],
        ...(answer.rent !== null ? ([["Rent for the block", rs(answer.rent)]] as [string, string][]) : []),
        ...(answer.pct !== null ? ([["Distributor's %", `${tidy(answer.pct)}%`]] as [string, string][]) : []),
        ["Distributor gets", answer.distributorAmt === null ? "Not worked out" : rs(answer.distributorAmt)],
        ["Theatre keeps", answer.svcAmt === null ? "Not worked out" : rs(answer.svcAmt)],
      ]
    : [];

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={work} className={`${card} space-y-4 p-5`}>
        <p className="text-sm text-faint">
          Pick a movie and a theatre, say which week or block of shows, and type the net for it. Nothing is saved: this only shows what the rules would
          give.
        </p>
        <Label text="Movie">
          <select className={field} value={form.movieId} onChange={(e) => set({ movieId: e.target.value })}>
            {data.movies.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Label>
        <Label text="Theatre and screen">
          <select className={field} value={form.screenId} onChange={(e) => set({ screenId: e.target.value })}>
            {screens.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Week, or block of shows">
            <input className={field} inputMode="numeric" value={form.period} onChange={(e) => set({ period: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          </Label>
          <Label text="Net for it ₹ (no GST, no mc)">
            <input className={field} inputMode="decimal" placeholder="7,00,000" value={form.net} onChange={(e) => set({ net: e.target.value.replace(/[^\d.,]/g, "") })} />
          </Label>
        </div>
        {problem && <Notice tone="error">{problem}</Notice>}
        <button type="submit" disabled={busy || !form.net || !form.period} className={primary}>{busy ? "Working…" : "Work it out"}</button>
      </form>

      <div className={card}>
        <div className={cardHead}>What the rules give</div>
        {!answer && <p className="px-4 py-8 text-center text-sm text-faint">The answer shows here, with the rule it used and why.</p>}
        {answer && (
          <div>
            <dl>
              {lines.map(([name, value], i) => (
                <div key={name} className={`flex items-baseline justify-between gap-4 border-b border-line px-4 py-2.5 ${i >= lines.length - 2 ? "bg-muted" : ""}`}>
                  <dt className="text-sm text-faint">{name}</dt>
                  <dd className={`text-right text-sm tabular-nums ${i >= lines.length - 2 ? "text-base font-semibold text-strong" : "text-body"}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="px-4 py-3 text-sm text-body">
              <span className="font-semibold text-strong">Why: </span>
              {answer.note}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
