"use client";

import Link from "next/link";
import type { Todo } from "@/backend/todo";
import { useApi } from "@/frontend/common/api";
import { card } from "@/frontend/common/ui";

const go = "shrink-0 text-sm font-medium text-brand-700 hover:underline";

/** What's waiting for the person signed in, so they know where to start. */
export default function TodoCard() {
  const { data } = useApi<Todo>("/api/todo", 60_000);
  if (!data) return null;
  const { steps, tasks } = data;
  const next = steps.find((s) => !s.done);

  return (
    <>
      {next && (
        <section className={`${card} overflow-hidden`}>
          <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">
            Getting started: {steps.filter((s) => s.done).length} of {steps.length} done
          </h3>
          <ol>
            {steps.map((s) => (
              <li key={s.key} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-xs font-bold ${
                    s.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-line"
                  }`}
                >
                  {s.done ? "✓" : ""}
                </span>
                <span className={`min-w-0 flex-1 text-sm ${s.done ? "text-faint" : s === next ? "font-medium text-strong" : "text-body"}`}>
                  {s.text}
                  {s.done && <span className="sr-only"> (done)</span>}
                </span>
                {!s.done && <Link href={s.href} className={go}>{s.action}</Link>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {tasks.length > 0 && (
        <section className={`${card} overflow-hidden`}>
          <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-strong">Waiting for you</h3>
          <ul>
            {tasks.map((t) => (
              <li key={t.key} className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 last:border-0">
                <span className="min-w-0 text-sm text-body">{t.text}</span>
                <Link href={t.href} className={go}>{t.action}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
