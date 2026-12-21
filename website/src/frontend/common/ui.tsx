"use client";

import type { ReactNode } from "react";
import type { ShowStatus } from "@/backend/shows/common";

// The small pieces every office page is made of.

export const field =
  "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-body outline-none focus:border-brand-400 disabled:opacity-60";
export const primary =
  "rounded-md bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40 dark:hover:bg-brand-600";
export const secondary =
  "rounded-md border border-line px-3 py-2 text-sm font-medium text-body hover:bg-chip disabled:opacity-40";
export const danger = "rounded-md px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-500/10";
export const card = "rounded-lg border border-line bg-surface";
export const th = "px-4 py-2.5 text-left text-xs font-medium text-faint";
export const thRight = "px-4 py-2.5 text-right text-xs font-medium text-faint";
export const td = "px-4 py-2.5 text-sm text-body";
/** A table row that opens something: the row takes openRow and the link in it openLink, which covers the row. */
export const openRow = "relative border-b border-line last:border-0 hover:bg-muted";
export const openLink = "font-medium text-strong after:absolute after:inset-0 hover:text-brand-700 hover:underline";
export const tdRight = "px-4 py-2.5 text-right text-sm tabular-nums text-body";

export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80">
        <h2 className="text-xl font-semibold tracking-tight text-strong">{title}</h2>
        {children && <p className="mt-0.5 max-w-2xl text-sm text-faint">{children}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Metric({ label, value, hint, swatch }: { label: string; value: string; hint?: string; swatch?: string }) {
  return (
    <div className={`${card} px-4 py-3.5`}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-faint">
        {swatch && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: swatch }} />}
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-strong">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-faint">{hint}</p>}
    </div>
  );
}

const TONES = {
  error: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  warn: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
};
export function Notice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-md border px-4 py-2.5 text-sm ${TONES[tone]}`}>
      {children}
    </p>
  );
}

const STATUS: Record<Exclude<ShowStatus, "OPEN">, { text: string; style: string }> = {
  SUBMITTED: { text: "Waiting", style: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  DID_NOT_RUN: { text: "Waiting", style: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  APPROVED: { text: "Approved", style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  SENT_BACK: { text: "Sent back", style: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
};
export function StatusBadge({ status }: { status: keyof typeof STATUS }) {
  const s = STATUS[status];
  return <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${s.style}`}>{s.text}</span>;
}

/** A small warning tag in a list, such as No rep. */
export const Flag = ({ children }: { children: string }) => (
  <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{children}</span>
);

export function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-faint">{text}</span>
      {children}
    </label>
  );
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K | ""; options: [K, string][]; onChange: (k: K) => void }) {
  return (
    <div className="flex w-fit items-center gap-1 rounded-lg border border-line bg-surface p-1">
      {options.map(([key, label]) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition ${
            value === key ? "bg-brand-600 text-white" : "text-body hover:bg-chip"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className="rounded p-1.5 text-faint hover:bg-chip hover:text-rose-500">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

export const CHART = {
  tickets: "var(--chart-tickets)",
  canteen: "var(--chart-canteen)",
  parking: "var(--chart-parking)",
  other: "var(--chart-other)",
};
