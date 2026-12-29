"use client";

import { useMemo, useState } from "react";
import type { RuleInfo, TermsPage } from "@/backend/sharing/store";
import { dayLabel } from "@/frontend/common/format";
import { card, cardHead, field, primary } from "@/frontend/common/ui";
import { closeness } from "@/shared/sharing";
import { scopeWords } from "@/shared/terms";
import { glanceOf, GROUPS, groupOf, namesOf } from "./names";
import RuleForm from "./RuleForm";

/** Every rule as one row: who it's for on the left, its numbers in small boxes on the right. A row opens the rule. */
export default function Rules({ data, reload }: { data: TermsPage; reload: () => void }) {
  /** A new rule, a rule being changed, or a copy to save as a new one. */
  const [open, setOpen] = useState<{ rule?: RuleInfo; copy?: boolean } | null>(null);
  const [words, setWords] = useState("");
  const names = useMemo(() => namesOf(data), [data]);

  // A search looks at the rule's name and every theatre and distributor it names, not only the few its row shows.
  const found = useMemo(() => {
    const w = words.trim().toLowerCase();
    if (!w) return data.rules;
    return data.rules.filter((r) =>
      [r.name, ...r.rule.scope.theatreIds.map(names.theatre), ...r.rule.scope.distributorIds.map(names.distributor)].join(" ").toLowerCase().includes(w)
    );
  }, [data.rules, names, words]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          className={`${field} max-w-sm`}
          placeholder="Find a theatre or distributor"
          aria-label="Find a theatre or distributor"
          value={words}
          onChange={(e) => setWords(e.target.value)}
        />
        <button onClick={() => setOpen({})} className={primary}>+ Add terms</button>
      </div>

      {GROUPS.map(([group, title, about]) => {
        const rules = found
          .filter((r) => groupOf(r.rule, data.theatres) === group)
          .sort((a, b) => closeness(b.rule) - closeness(a.rule) || a.name.localeCompare(b.name));
        if (!rules.length && words.trim()) return null;
        return (
          <section key={group} className={`${card} overflow-hidden`}>
            <div className={`${cardHead} flex flex-wrap items-baseline justify-between gap-x-3`}>
              <span>{title}</span>
              <span className="text-xs font-normal text-faint">{about}</span>
            </div>
            {!rules.length && <p className="px-4 py-6 text-sm text-faint">Nothing here yet.</p>}
            {rules.map((r) => {
              const over = r.endsOn !== null && r.endsOn < data.today;
              const notYet = r.startsOn > data.today;
              return (
                <button
                  key={r.id}
                  onClick={() => setOpen({ rule: r })}
                  className={`flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-muted focus-visible:bg-muted ${over ? "opacity-60" : ""}`}
                >
                  <span className="min-w-0 flex-1 basis-64">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-strong">{r.name}</span>
                      {over && <span className="rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">Stopped {dayLabel(r.endsOn!)}</span>}
                      {notYet && <span className="rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">From {dayLabel(r.startsOn)}</span>}
                    </span>
                    <span className="mt-0.5 block text-xs text-faint">{scopeWords(r.rule.scope, names)}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {glanceOf(r.rule).map((part, i) => (
                      <span key={i} className="flex items-center gap-1.5">
                        {part.lead && <span className="text-xs text-faint">{part.lead}</span>}
                        {part.steps.map((s, j) => (
                          <span
                            key={j}
                            className={`min-w-[52px] rounded-md border px-2 py-1 text-center ${
                              s.unset ? "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : "border-line bg-muted"
                            }`}
                          >
                            <span className="block text-[11px] leading-tight text-faint">{s.label}</span>
                            <span className={`block text-sm font-semibold tabular-nums ${s.unset ? "text-amber-800 dark:text-amber-300" : "text-strong"}`}>{s.value}</span>
                          </span>
                        ))}
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </section>
        );
      })}
      {!found.length && <p className="text-sm text-faint">No terms match &ldquo;{words}&rdquo;.</p>}

      <p className="text-xs text-faint">
        Click a row to change it. When a show fits more than one row, the closest one is used: one movie first, then a kind of movie, a distributor, a theatre.
      </p>

      {data.changes.length > 0 && (
        <details className={`${card} px-4 py-3`}>
          <summary className="cursor-pointer text-sm font-semibold text-brand-700">Who changed what</summary>
          <ul className="mt-2 space-y-1 text-sm text-body">
            {data.changes.map((c) => (
              <li key={c.id}>
                {c.what} <span className="text-faint">· {c.who} · {new Date(c.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {open && (
        <RuleForm
          key={`${open.rule?.id ?? "new"}${open.copy ? "-copy" : ""}`}
          data={data}
          rule={open.rule}
          copy={open.copy}
          onCopy={() => setOpen({ rule: open.rule, copy: true })}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
