"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import type { AccountRow, Statement } from "@/backend/bank";
import BankAccountForm from "@/frontend/bank/BankAccountForm";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { dayLabel, indiaDay, rs } from "@/frontend/common/format";
import { card, danger, field, Label, Metric, Notice, PageHead, primary, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { BANK_TYPES, MONEY_IN, MONEY_OUT } from "@/shared/bank-kinds";

async function downloadStatement({ account, from, to, total, days }: Statement) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const oldestFirst = [...days].reverse();
  const add = (title: string, rows: (string | number)[][]) => XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), title);
  add("Statement", [
    ["Date", "For", "Details", "Reference", "Money in", "Money out", "Balance"],
    [from, "Opening balance", "", "", "", "", total.opening],
    ...oldestFirst.flatMap((d) => d.rows.map((r) => [d.date, r.title, r.details, r.reference, r.moneyIn || "", r.moneyOut || "", r.balance])),
    [to, "Closing balance", "", "", total.moneyIn, total.moneyOut, total.closing],
  ]);
  add("Day by day", [["Date", "Opening", "Money in", "Money out", "Closing"], ...oldestFirst.map((d) => [d.date, d.opening, d.moneyIn, d.moneyOut, d.closing])]);
  XLSX.writeFile(book, `${account.name.replace(/[\\/:*?"<>|]/g, " ")} ${from} to ${to}.xlsx`);
}

export default function BankAccountPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [range, setRange] = useState({ from: "", to: "" });
  const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString();
  const { data, error, loading, load } = useApi<Statement>(`/api/bank/${id}${query ? `?${query}` : ""}`, 60_000);
  const [open, setOpen] = useState<"edit" | "entry" | "theatres" | null>(null);
  const [problem, setProblem] = useState("");

  async function act(work: () => Promise<unknown>) {
    setProblem("");
    try {
      await work();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }
  const saved = () => {
    setOpen(null);
    load();
  };

  if (!data) {
    return error ? (
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>
        {query && <button onClick={() => setRange({ from: "", to: "" })} className={secondary}>Show this month</button>}
      </div>
    ) : (
      <p className="text-sm text-faint">Loading…</p>
    );
  }
  const { account: a, total, days, theatres, cancelled, log } = data;
  const fed = theatres.filter((t) => t.accountId === id);
  const toggle = (what: typeof open) => setOpen(open === what ? null : what);

  const cancelEntry = (entryId: string) => {
    const reason = prompt("Why is this being cancelled? It stays on record.");
    if (reason === null) return;
    act(async () => {
      await api(`/api/bank/${id}/entries`, { method: "DELETE", body: { entryId, reason } });
      await load();
    });
  };

  return (
    <div className="space-y-5">
      <Link href="/admin/bank" className="text-sm font-medium text-brand-700 hover:underline">All accounts</Link>
      <PageHead
        title={a.name}
        actions={
          <>
            {a.active && <button onClick={() => toggle("entry")} className={primary}>Record money</button>}
            <button onClick={() => toggle("theatres")} className={secondary}>Link theatres</button>
            <button onClick={() => toggle("edit")} className={secondary}>Edit</button>
            <button
              onClick={() => act(async () => { await api(`/api/bank/${id}`, { method: "PATCH", body: { active: !a.active } }); await load(); })}
              className={secondary}
            >
              {a.active ? "Switch off" : "Switch on"}
            </button>
            {!days.length && !cancelled.length && !fed.length && (
              <button
                onClick={() => confirm(`Delete ${a.name}?`) && act(async () => { await api(`/api/bank/${id}`, { method: "DELETE" }); router.push("/admin/bank"); })}
                className={danger}
              >
                Delete
              </button>
            )}
          </>
        }
      >
        {[BANK_TYPES[a.type], a.bank, a.number && `account ${a.number}`, a.ifsc && `IFSC ${a.ifsc}`, a.holder, !a.active && "switched off"].filter(Boolean).join(", ")}.
        {" "}Opened with {rs(a.openingBalance)} at the start of {dayLabel(a.openingOn)}.
        {fed.length > 0 && ` Takes the collections of ${fed.map((t) => t.name).join(", ")}.`}
      </PageHead>
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      {open && (
        <div className={`${card} p-5`}>
          {open === "edit" && <BankAccountForm account={a} onCancel={() => setOpen(null)} onSaved={saved} />}
          {open === "entry" && <EntryForm accountId={id} openingOn={a.openingOn} onCancel={() => setOpen(null)} onSaved={saved} />}
          {open === "theatres" && <TheatresForm data={data} onCancel={() => setOpen(null)} onSaved={saved} />}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <Label text="From">
          <input type="date" className={field} value={data.from} min={a.openingOn} max={data.to} onChange={(e) => e.target.value && setRange({ from: e.target.value, to: data.to })} />
        </Label>
        <Label text="To">
          <input type="date" className={field} value={data.to} min={data.from} max={indiaDay()} onChange={(e) => e.target.value && setRange({ from: data.from, to: e.target.value })} />
        </Label>
        <button onClick={() => act(() => downloadStatement(data))} className={secondary}>Download Excel</button>
      </div>

      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
        <Metric label="Opening balance" value={rs(total.opening)} hint={`Start of ${dayLabel(data.from)}`} />
        <Metric label="Money in" value={rs(total.moneyIn)} />
        <Metric label="Money out" value={rs(total.moneyOut)} />
        <Metric label="Closing balance" value={rs(total.closing)} hint={data.to === indiaDay() ? "Now" : `End of ${dayLabel(data.to)}`} />
      </div>

      <section className={`${card} overflow-x-auto ${loading ? "opacity-60" : ""}`}>
        {days.length === 0 ? (
          <p className="px-4 py-6 text-sm text-faint">No money in or out on these days.</p>
        ) : (
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>For</th>
                <th className={th}>Reference</th>
                <th className={thRight}>Money in</th>
                <th className={thRight}>Money out</th>
                <th className={thRight}>Balance</th>
                <th className={th} aria-label="Cancel" />
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <Fragment key={d.date}>
                  <tr className="border-b border-line bg-muted">
                    <td colSpan={6} className="px-4 py-2 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                        <span className="font-semibold text-strong">{dayLabel(d.date)}</span>
                        <span className="tabular-nums text-body">
                          Opening {rs(d.opening)} <span className="mx-1 text-faint">→</span>
                          <b className="font-semibold text-strong">Closing {rs(d.closing)}</b>
                        </span>
                      </div>
                    </td>
                  </tr>
                  {[...d.rows].reverse().map((r) => (
                    <tr key={`${r.kind}${r.id}`} className="border-b border-line last:border-0">
                      <td className={td}>
                        <span className="font-medium text-strong">{r.title}</span>
                        {r.details && <div className="text-xs text-faint">{r.details}</div>}
                      </td>
                      <td className={td}>{r.reference}</td>
                      <td className={tdRight}>{r.moneyIn ? rs(r.moneyIn) : ""}</td>
                      <td className={tdRight}>{r.moneyOut ? rs(r.moneyOut) : ""}</td>
                      <td className={`${tdRight} font-medium text-strong`}>{rs(r.balance)}</td>
                      <td className="px-2 text-right">
                        {(r.kind === "entry" || r.kind === "transfer") && <button onClick={() => cancelEntry(r.id)} className={danger}>Cancel</button>}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {cancelled.length > 0 && (
        <section className={`${card} overflow-hidden`}>
          <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">Cancelled</h3>
          <ul>
            {cancelled.map((c) => (
              <li key={c.id} className="border-b border-line px-4 py-2.5 text-sm text-body last:border-0">
                <span className="line-through">{rs(c.amount)}</span>, {c.category}, {dayLabel(c.date)}. {c.reason} <span className="text-faint">({c.by})</span>
              </li>
            ))}
          </ul>
        </section>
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

type Direction = "in" | "out" | "transfer";

function EntryForm({ accountId, openingOn, onSaved, onCancel }: { accountId: string; openingOn: string; onSaved: () => void; onCancel: () => void }) {
  const { data } = useApi<{ accounts: AccountRow[] }>("/api/bank");
  const others = (data?.accounts ?? []).filter((a) => a.active && a.id !== accountId);
  const [form, setForm] = useState({ direction: "in" as Direction, date: indiaDay(), amount: "", category: "", toAccountId: "", reference: "", details: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api(`/api/bank/${accountId}/entries`, { method: "POST", body: form });
      onSaved();
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Kind">
          <select className={field} value={form.direction} onChange={(e) => set({ direction: e.target.value as Direction, category: "" })}>
            <option value="in">Money in</option>
            <option value="out">Money out</option>
            <option value="transfer">Transfer to my other account</option>
          </select>
        </Label>
        <Label text="Date">
          <input type="date" className={field} value={form.date} min={openingOn} max={indiaDay()} required onChange={(e) => set({ date: e.target.value })} />
        </Label>
        <Label text="Amount ₹">
          <input className={`${field} text-right`} inputMode="decimal" value={form.amount} autoFocus onChange={(e) => set({ amount: e.target.value.replace(/[^\d.]/g, "") })} />
        </Label>
        {form.direction === "transfer" ? (
          <Label text="To account">
            <select className={field} value={form.toAccountId} required onChange={(e) => set({ toAccountId: e.target.value })}>
              <option value="">{data && !others.length ? "Add another account first" : "Choose"}</option>
              {others.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Label>
        ) : (
          <Label text="For">
            <select className={field} value={form.category} required onChange={(e) => set({ category: e.target.value })}>
              <option value="">Choose</option>
              {(form.direction === "in" ? MONEY_IN : MONEY_OUT).map((c) => <option key={c}>{c}</option>)}
            </select>
          </Label>
        )}
        <Label text="UTR or cheque number">
          <input className={field} value={form.reference} maxLength={80} onChange={(e) => set({ reference: e.target.value })} />
        </Label>
        <Label text="Details">
          <input className={field} value={form.details} maxLength={300} onChange={(e) => set({ details: e.target.value })} />
        </Label>
      </div>
      <p className="text-sm text-faint">
        Record distributor payments on the distributor&apos;s page. They show here once you choose this account there. To bank cash, use a
        transfer.
      </p>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !form.amount} className={primary}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}

/** Which theatres' collections this account takes by itself. From today unless changed, so past days stay where they were. */
function TheatresForm({ data, onSaved, onCancel }: { data: Statement; onSaved: () => void; onCancel: () => void }) {
  const { account, theatres } = data;
  const [chosen, setChosen] = useState(() => new Set(theatres.filter((t) => t.accountId === account.id).map((t) => t.id)));
  const [from, setFrom] = useState(indiaDay());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api(`/api/bank/${account.id}/theatres`, { method: "PUT", body: { theatreIds: [...chosen], from } });
      onSaved();
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <p className="max-w-3xl text-sm text-body">
        Choose the theatres whose collections come to this account. Each show&apos;s tickets, canteen, parking and other income is then added as
        soon as it&apos;s sent from the app, on the day of the show. If some of it arrives later, such as online bookings, leave the theatre
        off and record the money when it comes.
      </p>
      {theatres.length === 0 ? (
        <p className="text-sm text-faint">No theatres yet. Add them under Theatres first.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {theatres.map((t) => (
            <label key={t.id} className="flex items-start gap-2 rounded-md border border-line px-3 py-2 text-sm text-body">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={chosen.has(t.id)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(t.id);
                  else next.delete(t.id);
                  setChosen(next);
                }}
              />
              <span>
                <span className="font-medium text-strong">{t.name}</span>{t.place && `, ${t.place}`}
                {t.accountId && t.accountId !== account.id && <span className="block text-xs text-faint">Now goes to {t.accountName}</span>}
              </span>
            </label>
          ))}
        </div>
      )}
      <div className="max-w-56">
        <Label text="Changes apply from">
          <input type="date" className={field} value={from} min={account.openingOn} max={indiaDay()} required onChange={(e) => setFrom(e.target.value)} />
        </Label>
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !theatres.length} className={primary}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
