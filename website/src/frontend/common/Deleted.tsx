"use client";

import { useState } from "react";
import { api, messageOf } from "./api";
import { card, Notice, secondary } from "./ui";

/** Something deleted, as its page lists it. at is an ISO time. */
export type DeletedItem = { id: string; name: string; detail: string; at: string };
const deletedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * Deleting and bringing back what a page lists. path is the route it's all under, such as /api/theatres,
 * and onChanged loads the page again. Show the notice at the top of the page.
 */
export function useDeleting(path: string, onChanged: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [last, setLast] = useState<{ id: string; name: string } | null>(null);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
      await onChanged();
      return true;
    } catch (e) {
      setProblem(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Asks first. The answer is whether it was deleted. */
  async function remove(item: { id: string; name: string }, what: string) {
    if (!confirm(`Delete ${item.name}?\n\n${what} You can undo this at any time.`)) return false;
    const done = await run(() => api(`${path}/${item.id}`, { method: "DELETE" }));
    if (done) setLast({ id: item.id, name: item.name });
    return done;
  }

  async function bringBack(id: string) {
    if (await run(() => api(`${path}/${id}/restore`, { method: "POST" }))) setLast(null);
  }

  const notice = problem ? (
    <Notice tone="error">{problem}</Notice>
  ) : last ? (
    <Notice tone="ok">
      Deleted {last.name}.{" "}
      <button type="button" disabled={busy} onClick={() => bringBack(last.id)} className="font-semibold underline underline-offset-2 disabled:opacity-40">
        Undo
      </button>
    </Notice>
  ) : null;

  return { busy, notice, remove, bringBack };
}

/** Everything deleted, folded away at the foot of its page. Nothing is drawn while there's none. */
export function DeletedList({ title, items, busy, onBringBack }: { title: string; items: DeletedItem[]; busy: boolean; onBringBack: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <details className={card}>
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-strong">
        {title} ({items.length})
      </summary>
      <ul className="border-t border-line">
        {items.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0">
            <span className="min-w-0">
              <span className="font-medium text-strong">{x.name}</span>
              <span className="block text-xs text-faint">{[x.detail, `deleted ${deletedOn(x.at)}`].filter(Boolean).join(", ")}</span>
            </span>
            <button type="button" disabled={busy} aria-label={`Bring back ${x.name}`} onClick={() => onBringBack(x.id)} className={secondary}>Bring back</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
