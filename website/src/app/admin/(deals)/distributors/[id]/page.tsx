"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import type { AccountRow } from "@/backend/bank";
import type { DistributorDetail } from "@/backend/distributors";
import BookingTable from "@/frontend/bookings/BookingTable";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { dayLabel, indiaDay, rs } from "@/frontend/common/format";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, danger, field, Label, Metric, Notice, PageHead, primary, secondary, td, tdRight, th, thRight } from "@/frontend/common/ui";
import DistributorForm, { balanceLabel } from "@/frontend/distributors/DistributorForm";
import { PAYMENT_MODES } from "@/shared/deals";

const balanceText = (n: number) => (n < 0 ? `${rs(-n)} advance` : rs(n));

async function downloadStatement({ distributor, statement, account }: DistributorDetail) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Date", "For", "Details", "Film hire with GST", "Paid", "TDS", "Balance to pay"],
    ...statement.map((l) => [l.date, l.text, l.detail, l.owed || "", l.paid || "", l.tds || "", l.balance]),
    ["", "Balance", "", "", "", "", account.balance],
  ]);
  XLSX.utils.book_append_sheet(book, sheet, "Statement");
  XLSX.writeFile(book, `${distributor.name.replace(/[\\/:*?"<>|]/g, " ")} statement ${indiaDay()}.xlsx`);
}

export default function DistributorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const runs = useCan("run");
  const pays = useCan("money");
  const { data, error, setData, load } = useApi<DistributorDetail>(`/api/distributors/${id}`);
  const [open, setOpen] = useState<"edit" | "pay" | null>(null);
  const [problem, setProblem] = useState("");

  async function act(work: () => Promise<unknown>) {
    setProblem("");
    try {
      await work();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-faint">Loading…</p>;
  const { distributor: d, account, statement, bookings, cancelled, log } = data;
  const unused = !bookings.length && !statement.length && !cancelled.length;

  const cancelPayment = (paymentId: string) => {
    const reason = prompt("Why is this payment being cancelled? It stays on record.");
    if (reason === null) return;
    act(async () => setData(await api<DistributorDetail>(`/api/distributors/${id}/payments`, { method: "DELETE", body: { paymentId, reason } })));
  };

  return (
    <div className="space-y-5">
      <Link href="/admin/distributors" className="text-sm font-medium text-brand-700 hover:underline">All distributors</Link>
      <PageHead
        title={d.name}
        actions={
          <>
            {pays && <button onClick={() => setOpen(open === "pay" ? null : "pay")} className={primary}>Record payment</button>}
            {runs && d.active && <Link href={`/admin/bookings?distributor=${id}`} className={secondary}>Add booking</Link>}
            {runs && <button onClick={() => setOpen(open === "edit" ? null : "edit")} className={secondary}>Edit</button>}
            {runs && (
              <button
                onClick={() => act(async () => { await api(`/api/distributors/${id}`, { method: "PATCH", body: { active: !d.active } }); await load(); })}
                className={secondary}
              >
                {d.active ? "Switch off" : "Switch on"}
              </button>
            )}
            {runs && unused && (
              <button
                onClick={() => confirm(`Delete ${d.name}?`) && act(async () => { await api(`/api/distributors/${id}`, { method: "DELETE" }); router.push("/admin/distributors"); })}
                className={danger}
              >
                Delete
              </button>
            )}
          </>
        }
      >
        {[d.area, d.contact, d.phone, d.email, d.gstin && `GSTIN ${d.gstin}`, d.pan && `PAN ${d.pan}`, !d.active && "switched off"].filter(Boolean).join(", ") ||
          "No contact details yet."}
        {d.note && ` ${d.note}`}
      </PageHead>
      {problem && <Notice tone="error">{problem}</Notice>}
      {open === "edit" && (
        <div className={`${card} p-5`}>
          <DistributorForm distributor={d} onCancel={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} />
        </div>
      )}
      {open === "pay" && (
        <div className={`${card} p-5`}>
          <PaymentForm detail={data} onCancel={() => setOpen(null)} onSaved={(next) => { setData(next); setOpen(null); }} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Film hire with GST" value={rs(account.hire)} />
        <Metric label="Paid" value={rs(account.paid)} />
        <Metric label="TDS" value={rs(account.tds)} />
        <Metric label={balanceLabel(account.balance)} value={rs(Math.abs(account.balance))} />
      </div>

      <section className={`${card} overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h3 className="text-sm font-semibold text-strong">Statement</h3>
          <button onClick={() => act(() => downloadStatement(data))} disabled={!statement.length} className={secondary}>Download Excel</button>
        </div>
        {statement.length === 0 ? (
          <p className="px-4 py-6 text-sm text-faint">Nothing owed or paid yet. Book a movie, and its film hire starts with the first show&apos;s tickets.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Date</th>
                  <th className={th}>For</th>
                  <th className={thRight}>Film hire with GST</th>
                  <th className={thRight}>Paid</th>
                  <th className={thRight}>TDS</th>
                  <th className={thRight}>Balance to pay</th>
                  <th className={th} aria-label="Cancel" />
                </tr>
              </thead>
              <tbody>
                {statement.map((l) => (
                  <tr key={l.key} className="border-b border-line last:border-0">
                    <td className={`${td} whitespace-nowrap`}>{dayLabel(l.date)}</td>
                    <td className={td}>
                      {l.bookingId && !l.paymentId ? (
                        <Link href={`/admin/bookings/${l.bookingId}`} className="font-medium text-strong hover:text-brand-700 hover:underline">{l.text}</Link>
                      ) : (
                        <span className="font-medium text-strong">{l.text}</span>
                      )}
                      <div className="text-xs text-faint">{l.detail}</div>
                    </td>
                    <td className={tdRight}>{l.owed ? rs(l.owed) : ""}</td>
                    <td className={tdRight}>{l.paid ? rs(l.paid) : ""}</td>
                    <td className={tdRight}>{l.tds ? rs(l.tds) : ""}</td>
                    <td className={`${tdRight} font-semibold text-strong`}>{balanceText(l.balance)}</td>
                    <td className="px-2 text-right">
                      {pays && l.paymentId && <button onClick={() => cancelPayment(l.paymentId!)} className={danger}>Cancel</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-strong">Bookings</h3>
        <BookingTable bookings={bookings} hide="distributor" empty="No movies booked from this distributor yet." />
      </section>

      {cancelled.length > 0 && (
        <section className={`${card} overflow-hidden`}>
          <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">Cancelled payments</h3>
          <ul>
            {cancelled.map((p) => (
              <li key={p.id} className="border-b border-line px-4 py-2.5 text-sm text-body last:border-0">
                <span className="line-through">{rs(p.amount)}</span> of {dayLabel(p.date)}
                {p.reference && `, ${p.reference}`}. {p.cancelled?.reason} <span className="text-faint">({p.cancelled?.by})</span>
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

function PaymentForm({ detail, onSaved, onCancel }: { detail: DistributorDetail; onSaved: (d: DistributorDetail) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    direction: "paid",
    date: indiaDay(),
    amount: "",
    tds: "",
    mode: PAYMENT_MODES[0],
    reference: "",
    bookingId: "",
    accountId: "",
    note: "",
  });
  const { data: bank } = useApi<{ accounts: AccountRow[] }>("/api/bank");
  const accounts = (bank?.accounts ?? []).filter((a) => a.active);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const digits = (v: string) => v.replace(/[^\d.]/g, "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      onSaved(await api<DistributorDetail>(`/api/distributors/${detail.distributor.id}/payments`, {
        method: "POST",
        body: { ...form, accountId: form.accountId === "none" ? "" : form.accountId },
      }));
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Kind">
          <select className={field} value={form.direction} onChange={(e) => set({ direction: e.target.value, tds: "" })}>
            <option value="paid">Paid to the distributor</option>
            <option value="received">Paid back by the distributor</option>
          </select>
        </Label>
        <Label text="Date">
          <input type="date" className={field} value={form.date} max={indiaDay()} required onChange={(e) => set({ date: e.target.value })} />
        </Label>
        <Label text="Amount ₹">
          <input className={`${field} text-right`} inputMode="decimal" value={form.amount} autoFocus onChange={(e) => set({ amount: digits(e.target.value) })} />
        </Label>
        {form.direction === "paid" && (
          <Label text="TDS deducted ₹ (on top of the amount)">
            <input className={`${field} text-right`} inputMode="decimal" value={form.tds} onChange={(e) => set({ tds: digits(e.target.value) })} />
          </Label>
        )}
        <Label text="Paid by">
          <select className={field} value={form.mode} onChange={(e) => set({ mode: e.target.value })}>
            {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Label>
        {accounts.length > 0 && (
          <Label text={form.direction === "paid" ? "From account" : "Into account"}>
            <select className={field} value={form.accountId} required={!!form.amount} onChange={(e) => set({ accountId: e.target.value })}>
              <option value="">Choose</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="none">Not one of these</option>
            </select>
          </Label>
        )}
        <Label text="UTR or cheque number">
          <input className={field} value={form.reference} maxLength={80} onChange={(e) => set({ reference: e.target.value })} />
        </Label>
        <Label text="For">
          <select className={field} value={form.bookingId} onChange={(e) => set({ bookingId: e.target.value })}>
            <option value="">On account</option>
            {detail.bookings.map((b) => <option key={b.id} value={b.id}>{b.movieName}, {b.theatreName}</option>)}
          </select>
        </Label>
        <Label text="Note">
          <input className={field} value={form.note} maxLength={300} onChange={(e) => set({ note: e.target.value })} />
        </Label>
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || (!form.amount && !form.tds)} className={primary}>{busy ? "Saving…" : "Save payment"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
