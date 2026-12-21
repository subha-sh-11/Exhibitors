"use client";

import Link from "next/link";
import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import type { ShowStatus } from "@/backend/shows/common";
import type { DayStatus, TheatreDay } from "@/backend/shows/theatre-day";
import { api, messageOf, useApi } from "@/frontend/common/api";
import Drawer from "@/frontend/common/Drawer";
import { clock, count, rs } from "@/frontend/common/format";
import { field, Notice, primary, secondary } from "@/frontend/common/ui";
import ShowEntryForm from "@/frontend/shows/ShowEntryForm";
import { NOTHING_SOLD, type ShowSales, type TicketLine } from "@/shared/lines";

// One theatre on one day of a movie, opened from the movie's daily report: each show time,
// what was entered for it, and how the day's money is shared.

type Show = TheatreDay["shows"][number];

const DAY_STATUS: Record<DayStatus, [string, string]> = {
  NONE: ["Not submitted", "bg-chip text-body"],
  WAITING: ["Waiting for approval", "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"],
  SENT_BACK: ["Sent back", "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"],
  APPROVED: ["Approved", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
};
const SHOW_STATUS: Record<ShowStatus | "OTHER", [string, string]> = {
  OPEN: ["To enter", "bg-chip text-body"],
  OTHER: ["Other movie", "bg-chip text-faint"],
  SUBMITTED: ["Waiting", "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"],
  DID_NOT_RUN: ["Didn't run", "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"],
  APPROVED: ["Approved", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
  SENT_BACK: ["Sent back", "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"],
};
const Pill = ({ style, children }: { style: string; children: ReactNode }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${style}`}>{children}</span>
);

const keyOf = (s: { screenId: string; slotKey: string }) => `${s.screenId}|${s.slotKey}`;
/** "2026-12-19" as 19 Dec 2026. */
const fullDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const salesOf = (s: Show): ShowSales => ({ tickets: s.tickets, canteen: s.canteen, parking: s.parking, other: s.other, online: s.online, is3d: s.is3d, mc: s.mc });
/** A new show starts at the theatre's prices, with nothing sold yet. */
const fresh = (tickets: TicketLine[], mc: number): ShowSales => ({ ...NOTHING_SOLD, tickets, mc });
/** What was entered, with the theatre's other seat classes after it. */
const correcting = (s: Show, starting: TicketLine[]): ShowSales => {
  const listed = new Set(s.tickets.map((t) => t.item.toLowerCase()));
  return { ...salesOf(s), tickets: [...s.tickets, ...starting.filter((t) => !listed.has(t.item.toLowerCase()))] };
};

export default function TheatreDayDrawer({
  movieId,
  theatreId,
  date,
  onChanged,
  onClose,
}: {
  movieId: string;
  theatreId: string;
  date: string;
  /** After anything is saved, so the report behind catches up. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const base = `/api/movies/${encodeURIComponent(movieId)}/theatres/${encodeURIComponent(theatreId)}/day`;
  const { data: view, error, load } = useApi<TheatreDay>(`${base}?date=${date}`, 30_000);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [extra, setExtra] = useState<{ screenId: string; name: string; time: string; ready: boolean } | null>(null);
  const [askBack, setAskBack] = useState(false);
  const [note, setNote] = useState("");

  /** Runs one change, then loads the day again. True when it worked. */
  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem("");
    setSaved("");
    try {
      await work();
      setSaved(done);
      load();
      onChanged();
      return true;
    } catch (e) {
      setProblem(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const mine = view?.shows.filter((s) => s.id && !s.otherMovie) ?? [];
  const canEnter = !!view && !view.why && view.status !== "APPROVED";
  const send = (s: Pick<Show, "screenId" | "slotKey">, body: object, extraShow?: { label: string; time: string }) =>
    act(
      () => api(base, { method: "PUT", body: { date, screenId: s.screenId, slotKey: s.slotKey, ...(extraShow ? { ...extraShow, isExtra: true } : {}), ...body } }),
      "Show saved."
    );
  const decide = (action: "approve" | "send_back" | "reopen", ids: string[], text = "") =>
    act(
      () => api("/api/shows", { method: "POST", body: { action, ids, note: text } }),
      action === "approve" ? "Theatre approved for the day." : action === "reopen" ? "Reopened. Correct the shows, then approve again." : "Sent back to the theatre."
    );

  const managers = view?.managers ?? [];
  const contact = view && (
    <div className="ml-auto text-right text-xs text-faint">
      {managers.length ? (
        managers.map((p) => (
          <p key={`${p.name}${p.phone}`}>
            Manager <b className="font-semibold text-strong">{p.name}</b>
            {p.phone && (
              <>
                {" · "}
                <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="font-medium tabular-nums text-brand-700 hover:underline dark:text-brand-300">{p.phone}</a>
              </>
            )}
          </p>
        ))
      ) : (
        <p>No manager for this theatre</p>
      )}
    </div>
  );

  const waiting = mine.filter((s) => s.status === "SUBMITTED" || s.status === "DID_NOT_RUN");
  const actions = !view ? null : view.status === "APPROVED" ? (
    <>
      <span className="text-sm text-faint">Approved{mine[0]?.decidedBy ? ` by ${mine[0].decidedBy}` : ""}.</span>
      <button type="button" disabled={busy} onClick={() => decide("reopen", mine.map((s) => s.id))} className={secondary}>Reopen</button>
    </>
  ) : waiting.length ? (
    <>
      <button type="button" disabled={busy} onClick={() => decide("approve", waiting.map((s) => s.id))} className={primary}>Approve theatre</button>
      <button type="button" disabled={busy} onClick={() => setAskBack(true)} className={secondary}>Send back</button>
    </>
  ) : view.status === "SENT_BACK" ? (
    <span className="text-sm text-faint">Sent back. Waiting for the theatre to correct it.</span>
  ) : (
    <span className="text-sm text-faint">Enter a show to approve this theatre.</span>
  );

  const sub = view && [view.theatre.centre, view.theatre.district, ...managers.map((p) => `Manager ${p.name}`)].filter(Boolean).join(" · ");
  const cols = canEnter ? 5 : 4;

  return (
    <Drawer
      label={`Shows at ${view?.theatre.name ?? "the theatre"}`}
      eyebrow={[view?.dayName, fullDate(date)].filter(Boolean).join(" · ")}
      title={view?.theatre.name ?? "Loading…"}
      sub={sub}
      wide
      action={
        <Link href={`/admin/movies/${encodeURIComponent(movieId)}/theatres/${encodeURIComponent(theatreId)}?date=${date}`} className={`${secondary} whitespace-nowrap py-1.5`}>
          Open theatre page
        </Link>
      }
      onClose={onClose}
      footer={
        <>
          {actions}
          {contact}
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {!view && !error && <p className="text-sm text-faint">Loading…</p>}
      {view && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Pill style={DAY_STATUS[view.status][1]}>{DAY_STATUS[view.status][0]}</Pill>
            <span className="text-sm text-faint">{view.movie.name}</span>
          </div>
          {problem && <Notice tone="error">{problem}</Notice>}
          {saved && !problem && <Notice tone="ok">{saved}</Notice>}
          {view.why && <Notice tone="warn">{view.why}</Notice>}
          {view.closedAt && view.status !== "APPROVED" && (
            <p className="text-sm text-faint">
              {view.closedBy ?? "The theatre"} closed this day from the phone at{" "}
              {new Date(view.closedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}. Every show is in.
            </p>
          )}
          {!view.closedAt && view.figures && view.status !== "APPROVED" && managers.length > 0 && (
            <p className="text-sm text-faint">The theatre hasn&apos;t closed this day yet, so more shows may come.</p>
          )}
          {canEnter && <p className="text-sm text-faint">Enter only the shows of this movie. A show time that played something else stays empty.</p>}

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  {["Show", "Tickets / seats", "Gross", "Status"].map((h, i) => (
                    <th key={h} className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-faint ${i === 1 || i === 2 ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                  {canEnter && <th />}
                </tr>
              </thead>
              <tbody>
                {view.shows.map((s) => {
                  const key = keyOf(s);
                  const open = editing === key;
                  const entered = !!s.id && !s.otherMovie;
                  const ran = entered && !s.reason;
                  const status = s.otherMovie ? SHOW_STATUS.OTHER : SHOW_STATUS[s.status];
                  return (
                    <Fragment key={key}>
                      <tr className="border-b border-line last:border-0">
                        <td className="px-4 py-2.5 text-sm">
                          <b className="font-semibold text-strong">
                            {view.screens.length > 1 ? `${s.screenName} · ` : ""}
                            {s.label}
                          </b>
                          <span className="block text-xs text-faint">
                            {[s.time ? clock(s.time) : s.isExtra ? "Extra show" : "", s.otherMovie ? `Played ${s.otherMovie}` : "", s.reason ? `Didn't run: ${s.reason}` : "", entered && s.enteredBy ? `by ${s.enteredBy}` : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {s.timeReason && s.usualTime && (
                            <span className="block text-xs text-amber-700 dark:text-amber-300">Moved from {clock(s.usualTime)}: {s.timeReason}</span>
                          )}
                          {s.status === "SENT_BACK" && s.note && <span className="block text-xs text-rose-700 dark:text-rose-300">Sent back: {s.note}</span>}
                        </td>
                        <td className={`px-4 py-2.5 text-right text-sm tabular-nums ${s.seats && s.audience > s.seats ? "font-semibold text-rose-600" : "text-body"}`}>
                          {ran ? `${count(s.audience)}${s.seats ? ` / ${count(s.seats)}` : ""}` : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right text-sm tabular-nums text-body">{ran ? rs(s.ticketTotal) : "—"}</td>
                        <td className="px-4 py-2.5">
                          <Pill style={status[1]}>{status[0]}</Pill>
                        </td>
                        {canEnter && (
                          <td className="px-4 py-2.5 text-right">
                            {!s.otherMovie && s.status !== "APPROVED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setProblem("");
                                  setSaved("");
                                  setExtra(null);
                                  setEditing(open ? null : key);
                                }}
                                className={`${secondary} py-1`}
                              >
                                {open ? "Close" : entered ? "Edit" : "Enter"}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                      {open && canEnter && (
                        <tr className="border-b border-line">
                          <td colSpan={cols} className="px-3 py-3">
                            <ShowEntryForm
                              key={key}
                              initial={entered ? correcting(s, view.starting) : fresh(view.starting, view.mc)}
                              seats={s.seats}
                              busy={busy}
                              entered={entered}
                              onSave={async (sales) => (await send(s, sales)) && setEditing(null)}
                              onDidNotRun={async (reason) => (await send(s, { didNotRun: reason })) && setEditing(null)}
                              onClear={async () =>
                                (await act(() => api(base, { method: "DELETE", body: { date, screenId: s.screenId, slotKey: s.slotKey } }), `${s.label} cleared.`)) &&
                                setEditing(null)
                              }
                              onCancel={() => setEditing(null)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!view.shows.length && (
                  <tr>
                    <td colSpan={cols} className="px-4 py-8 text-center text-sm text-faint">
                      {view.screens.length ? "No show times set for this theatre. Add one below." : "This theatre has no screens yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {canEnter && view.screens.length > 0 && (
            <AddShow
              screens={view.screens}
              extra={extra}
              setExtra={(x) => {
                setEditing(null);
                setExtra(x);
              }}
              starting={view.starting}
              mc={view.mc}
              busy={busy}
              onSave={async (x, body) => {
                const slotKey = `extra-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
                if (await send({ screenId: x.screenId, slotKey }, body, { label: x.name.trim(), time: x.time })) setExtra(null);
              }}
            />
          )}

          {askBack && (
            <form
              className="space-y-2 rounded-lg border border-line bg-surface p-4"
              onSubmit={async (e: FormEvent) => {
                e.preventDefault();
                const ids = mine.filter((s) => s.status !== "SENT_BACK").map((s) => s.id);
                if (await decide("send_back", ids, note)) {
                  setAskBack(false);
                  setNote("");
                }
              }}
            >
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-faint">What should the theatre check?</span>
                <textarea autoFocus rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Such as: recheck the ticket counts against the counter report." className={field} />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !note.trim()} className={primary}>Send back</button>
                <button type="button" onClick={() => setAskBack(false)} className={secondary}>Cancel</button>
              </div>
            </form>
          )}

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">How the share is worked out</h3>
            <Working view={view} />
          </section>
        </>
      )}
    </Drawer>
  );
}

/** "+ Add a show": a show beyond the theatre's usual times. Its name and time first, then what it sold. */
function AddShow({
  screens,
  extra,
  setExtra,
  starting,
  mc,
  busy,
  onSave,
}: {
  screens: TheatreDay["screens"];
  extra: { screenId: string; name: string; time: string; ready: boolean } | null;
  setExtra: (x: { screenId: string; name: string; time: string; ready: boolean } | null) => void;
  starting: TicketLine[];
  mc: number;
  busy: boolean;
  onSave: (x: { screenId: string; name: string; time: string }, body: object) => void;
}) {
  if (!extra) {
    return (
      <button type="button" onClick={() => setExtra({ screenId: screens[0].id, name: "", time: "", ready: false })} className={secondary}>
        + Add a show
      </button>
    );
  }
  const screen = screens.find((x) => x.id === extra.screenId);
  if (extra.ready) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-semibold text-strong">
          {screens.length > 1 ? `${screen?.name} · ` : ""}
          {extra.name} <span className="font-normal text-faint">{clock(extra.time)}</span>
        </p>
        <ShowEntryForm
          initial={fresh(starting, mc)}
          seats={screen?.seats ?? 0}
          busy={busy}
          entered={false}
          onSave={(sales) => onSave(extra, sales)}
          onDidNotRun={(reason) => onSave(extra, { didNotRun: reason })}
          onClear={() => setExtra(null)}
          onCancel={() => setExtra(null)}
        />
      </div>
    );
  }
  return (
    <form
      className="space-y-3 rounded-lg border border-line bg-surface p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setExtra({ ...extra, ready: true });
      }}
    >
      <div>
        <h3 className="text-sm font-semibold text-strong">Add a show</h3>
        <p className="text-xs text-faint">A show beyond the theatre&apos;s usual times</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {screens.length > 1 && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-faint">Screen</span>
            <select value={extra.screenId} onChange={(e) => setExtra({ ...extra, screenId: e.target.value })} className={field}>
              {screens.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-faint">Show name</span>
          <input required autoFocus maxLength={60} value={extra.name} onChange={(e) => setExtra({ ...extra, name: e.target.value })} placeholder="Such as Late night" className={field} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-faint">Start time</span>
          <input required type="time" value={extra.time} onChange={(e) => setExtra({ ...extra, time: e.target.value })} className={field} />
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={!extra.name.trim() || !extra.time} className={primary}>Next: tickets</button>
        <button type="button" onClick={() => setExtra(null)} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}

/** Gross, less GST and the maintenance charge, is the nett; the booking shares the nett; canteen, parking and other income are the theatre's own. */
function Working({ view }: { view: TheatreDay }) {
  const f = view.figures;
  if (!f) return <p className="text-sm text-faint">Figures appear once a show is entered.</p>;
  const d = view.deal;
  const Line = ({ label, note, value, minus, strong }: { label: string; note?: string; value: string; minus?: boolean; strong?: boolean }) => (
    <div className={`flex items-start justify-between gap-4 py-2 ${strong ? "border-t border-line font-semibold text-strong" : "text-body"}`}>
      <span className="text-sm">
        {minus && <span className="mr-1 text-faint">−</span>}
        {label}
        {note && <small className="block text-xs font-normal text-faint">{note}</small>}
      </span>
      <b className="text-sm tabular-nums">{value}</b>
    </div>
  );
  const extras = [
    ["Canteen", f.canteen],
    ["Parking", f.parking],
    ["Other income", f.other],
  ].filter(([, n]) => Number(n) > 0) as [string, number][];
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-1">
      <Line label="Gross" note={`${count(f.audience)} tickets across ${f.shows} show${f.shows === 1 ? "" : "s"}${f.seats ? `, ${Math.round((f.audience / f.seats) * 100)}% of the seats` : ""}`} value={rs(f.gross)} />
      <Line label="GST" note="5% on tickets of ₹105 or less, 18% above and for 3D" value={rs(f.gst)} minus />
      {f.mc > 0 && <Line label="Maintenance charge" note="Before its 18% GST. The theatre's own, so it isn't shared" value={rs(f.mc)} minus />}
      <Line label="Nett" value={rs(f.nett)} strong />
      {d ? (
        <>
          <Line label={`Film hire to ${d.distributor}`} note={`${d.text}. ${d.basis}`} value={rs(d.hire)} minus />
          {d.hireGst > 0 && <Line label={`GST on the film hire, ${d.gstRate}%`} note="Paid to the distributor with the hire" value={rs(d.hireGst)} />}
          <Line label="The theatre keeps of the nett" value={rs(d.kept)} strong />
        </>
      ) : (
        <Line
          label="Share rule"
          note="There's no booking for this movie at this theatre on this day. Add one in Bookings."
          value="No booking"
        />
      )}
      {extras.map(([label, n]) => (
        <Line key={label} label={`+ ${label}`} note="The theatre's own" value={rs(n)} />
      ))}
      <Line label="Collected in all" note="Tickets with their GST, canteen, parking and other income" value={rs(f.collected)} strong />
    </div>
  );
}
