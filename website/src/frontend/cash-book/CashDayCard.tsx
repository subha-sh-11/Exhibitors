"use client";

import type { ReactNode } from "react";
import type { CashDay, MoneyOut } from "@/backend/cash-book/book";
import { count, dayLabel, rs } from "@/frontend/common/format";
import { card } from "@/frontend/common/ui";
import { ONLINE } from "@/shared/lines";
import { round2 } from "@/shared/money";

/** One day of a cash book, folded to its sums. Opened, it has money in on the left and money out on the right. */
export default function CashDayCard({
  day: d,
  isToday,
  open,
  onEdit,
}: {
  day: CashDay;
  isToday: boolean;
  open: boolean;
  /** Left out when nothing can be changed. */
  onEdit?: (entry: MoneyOut) => void;
}) {
  const collected = [
    ["Tickets", d.ticketTotal],
    ["Canteen", d.canteenTotal],
    ["Parking", d.parkingTotal],
    ["Other income", d.otherTotal],
  ] as const;
  const left = isToday && !d.closed ? "Cash now" : "Closing cash";
  return (
    <details open={open} className={`${card} group`}>
      <summary className="grid cursor-pointer list-none grid-cols-2 items-center gap-x-4 gap-y-2 px-4 py-3 text-sm hover:bg-muted sm:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_1rem]">
        <span className="col-span-2 sm:col-span-1">
          <span className="font-semibold text-strong">{dayLabel(d.date)}</span>
          <span className="block text-xs text-faint">
            {count(d.shows)} {d.shows === 1 ? "show" : "shows"}
            {d.closed ? ", day closed" : ""}
          </span>
        </span>
        <Sum label="Opening cash" value={d.opening} />
        <Sum label="Cash in" value={d.cashIn} />
        <Sum label="Money out" value={d.moneyOut} />
        <Sum label={left} value={d.closing} strong />
        <svg viewBox="0 0 20 20" className="hidden h-4 w-4 text-faint transition group-open:rotate-180 sm:block" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path d="M5 8l5 5 5-5" />
        </svg>
      </summary>

      <div className="grid border-t border-line md:grid-cols-2 md:divide-x md:divide-line">
        <Side title="Money in" total={round2(d.opening + d.cashIn)}>
          <Line name="Opening cash" amount={d.opening} />
          {collected.map(([name, amount]) => (amount ? <Line key={name} name={name} amount={amount} /> : null))}
          {ONLINE.map((o) => (d.onlineBy[o.key] ? <Line key={o.key} name={`Less ${o.title}`} note="Not cash, so taken off" amount={-d.onlineBy[o.key]} /> : null))}
        </Side>
        <Side title="Money out" total={round2(d.moneyOut + d.closing)}>
          {d.entries.map((e) => (
            <Line
              key={e.id}
              name={e.title}
              note={[e.note, `by ${e.enteredBy}`].filter(Boolean).join(", ")}
              amount={e.amount}
              action={
                onEdit && (
                  <button type="button" onClick={() => onEdit(e)} aria-label={`Edit ${e.title}, ${rs(e.amount)}`} className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                    Edit
                  </button>
                )
              }
            />
          ))}
          {!d.entries.length && <p className="py-1.5 text-sm text-faint">Nothing went out.</p>}
          <Line name={left} note="Should be at the theatre" amount={d.closing} strong />
        </Side>
      </div>
    </details>
  );
}

const Sum = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <span className="sm:text-right">
    <span className="block text-xs text-faint">{label}</span>
    <span className={`tabular-nums ${value < 0 ? "text-rose-600" : strong ? "text-strong" : "text-body"} ${strong ? "font-semibold" : ""}`}>{rs(value)}</span>
  </span>
);

/** Both sides come to the same total, as in a cash book kept by hand. */
const Side = ({ title, total, children }: { title: string; total: number; children: ReactNode }) => (
  <section className="flex flex-col border-b border-line px-4 py-3 last:border-0 md:border-b-0">
    <h3 className="mb-1 text-xs font-semibold text-faint">{title}</h3>
    <div className="flex-1">{children}</div>
    <p className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-semibold text-strong">
      Total <span className="tabular-nums">{rs(total)}</span>
    </p>
  </section>
);

const Line = ({ name, note, amount, strong, action }: { name: string; note?: string; amount: number; strong?: boolean; action?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
    <span className="min-w-0">
      <span className={strong ? "font-semibold text-strong" : "text-body"}>{name}</span>
      {note && <span className="block text-xs text-faint">{note}</span>}
    </span>
    <span className="flex shrink-0 items-baseline gap-3">
      {action}
      <span className={`tabular-nums ${amount < 0 && strong ? "text-rose-600" : "text-strong"} ${strong ? "font-semibold" : ""}`}>{rs(amount)}</span>
    </span>
  </div>
);
