"use client";

import { Fragment, useState } from "react";
import type { OfficeShow } from "@/backend/shows/office";
import { clock, count, dayLabel, rs } from "@/frontend/common/format";
import { card, secondary, StatusBadge, td, tdRight, th, thRight } from "@/frontend/common/ui";
import { parkingOverSlots, ticketsSold } from "@/shared/lines";
import ShowDetails, { type Decide } from "./ShowDetails";
import { isWaiting, overSeats, sum } from "./status";

export type GroupBy = "day" | "theatre" | "movie";
type Group = { key: string; name: string; place?: string; shows: OfficeShow[] };

/** The newest day in a group. */
const latest = (g: Group) => g.shows.reduce((d, s) => (s.date > d ? s.date : d), "");

const byText = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
const KINDS = {
  day: { key: (s: OfficeShow) => s.date, name: (s: OfficeShow) => dayLabel(s.date), order: (a: Group, b: Group) => byText(b.key, a.key) },
  // The theatre that sent most recently first.
  theatre: {
    key: (s: OfficeShow) => s.theatreId,
    name: (s: OfficeShow) => s.theatreName,
    order: (a: Group, b: Group) => byText(latest(b), latest(a)) || byText(a.name, b.name),
  },
  movie: { key: (s: OfficeShow) => s.movieId, name: (s: OfficeShow) => s.movieName, order: (a: Group, b: Group) => byText(a.name, b.name) },
};
function groupsOf(shows: OfficeShow[], by: GroupBy): Group[] {
  const all = new Map<string, Group>();
  for (const s of shows) {
    const key = KINDS[by].key(s);
    const g = all.get(key) ?? { key, name: KINDS[by].name(s), place: by === "theatre" ? s.theatrePlace : undefined, shows: [] };
    g.shows.push(s);
    all.set(key, g);
  }
  return [...all.values()].sort(KINDS[by].order);
}
/** Screen by screen, and each screen's shows from morning to night. */
function screensOf(shows: OfficeShow[]): Group[] {
  const all = new Map<string, Group>();
  for (const s of [...shows].sort((a, b) => byText(a.time ?? "", b.time ?? ""))) {
    const key = `${s.theatreId} ${s.screenName}`;
    const g = all.get(key) ?? { key, name: s.screenName, place: s.theatreName, shows: [] };
    g.shows.push(s);
    all.set(key, g);
  }
  return [...all.values()].sort((a, b) => byText(a.place ?? "", b.place ?? "") || byText(a.name, b.name));
}

const shows = (n: number) => `${count(n)} ${n === 1 ? "show" : "shows"}`;
const amber = "text-amber-700 dark:text-amber-300";

/** Who sent a theatre's shows, each name once. */
const senders = (shows: OfficeShow[]) => [...new Set(shows.map((s) => s.enteredBy).filter(Boolean))].join(", ");

/**
 * Shows in groups that open and close. By theatre or movie, each holds its days; by day, each day holds its theatres.
 * The newest group starts open, and so does any with a show to approve.
 */
export default function ShowList({
  shows: all,
  by,
  openAll,
  runs,
  busy,
  onDecide,
}: {
  shows: OfficeShow[];
  by: GroupBy;
  /** Start with every group open, such as when only the waiting shows are listed. */
  openAll: boolean;
  runs: boolean;
  busy: boolean;
  onDecide: Decide;
}) {
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const groups = groupsOf(all, by);
  const isOpen = (g: Group, i: number) => toggled[`${by} ${g.key}`] ?? (openAll || i === 0 || (runs && g.shows.some(isWaiting)));
  const setEvery = (open: boolean) => setToggled((t) => ({ ...t, ...Object.fromEntries(groups.map((g) => [`${by} ${g.key}`, open])) }));
  const everyOpen = groups.every(isOpen);

  return (
    <div className="space-y-3">
      {groups.length > 1 && (
        <div className="flex justify-end">
          <button onClick={() => setEvery(!everyOpen)} className="text-sm font-medium text-brand-700 hover:underline">{everyOpen ? "Close all" : "Open all"}</button>
        </div>
      )}
      {groups.map((g, i) => {
        const open = isOpen(g, i);
        const waiting = g.shows.filter(isWaiting).length;
        const back = g.shows.filter((s) => s.status === "SENT_BACK").length;
        return (
          <section key={g.key} className={`${card} overflow-hidden`}>
            <h3>
              <button
                aria-expanded={open}
                onClick={() => setToggled((t) => ({ ...t, [`${by} ${g.key}`]: !open }))}
                className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-muted"
              >
                <svg viewBox="0 0 24 24" aria-hidden className={`h-4 w-4 shrink-0 text-faint transition ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M9 6l6 6-6 6" />
                </svg>
                <span className="text-base font-semibold text-strong">{g.name}</span>
                {g.place && <span className="text-sm text-body">{g.place}</span>}
                <span className="text-sm text-faint">{shows(g.shows.length)}</span>
                {by === "theatre" && senders(g.shows) && <span className="text-sm text-faint">Sent by {senders(g.shows)}</span>}
                {waiting > 0 && <span className={`text-sm font-medium ${amber}`}>{count(waiting)} waiting</span>}
                {back > 0 && <span className="text-sm font-medium text-rose-700 dark:text-rose-300">{count(back)} sent back</span>}
                <span className="ml-auto text-base font-semibold tabular-nums text-strong">{rs(sum(g.shows, (s) => s.income))}</span>
              </button>
            </h3>
            {open &&
              groupsOf(g.shows, by === "day" ? "theatre" : "day").map((part, n) => (
                <Part key={part.key} part={part} titles={n === 0} withTheatre={by === "movie"} runs={runs} busy={busy} onDecide={onDecide} />
              ))}
          </section>
        );
      })}
    </div>
  );
}

/** One theatre's day, screen by screen: the shows, their total, and one button to approve what's waiting. */
function Part({ part, titles, withTheatre, runs, busy, onDecide }: { part: Group; titles: boolean; withTheatre: boolean; runs: boolean; busy: boolean; onDecide: Decide }) {
  const [open, setOpen] = useState("");
  const rows = part.shows;
  const waiting = rows.filter(isWaiting);
  const screens = screensOf(rows);
  const named = withTheatre || screens.length > 1;
  return (
    <div className="border-t border-line">
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-muted px-4 py-2">
        <h4 className="text-sm font-semibold text-strong">{part.name}</h4>
        <span className="text-sm text-faint">{[!named && screens[0].name, shows(rows.length)].filter(Boolean).join(", ")}</span>
        {runs && waiting.length > 0 && (
          <button disabled={busy} onClick={() => onDecide("approve", waiting.map((s) => s.id))} className={`${secondary} ml-auto !py-1`} aria-label={`Approve ${count(waiting.length)} at ${part.name}`}>
            Approve {count(waiting.length)}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] table-fixed">
          <colgroup>
            <col className="w-[17%]" /><col className="w-[17%]" /><col className="w-[14%]" /><col className="w-[10%]" /><col className="w-[9%]" /><col className="w-[9%]" /><col className="w-[12%]" /><col className="w-[12%]" />
          </colgroup>
          <thead className={titles ? "" : "sr-only"}>
            <tr className="border-y border-line">
              <th className={th}>Show</th>
              <th className={th}>Movie</th>
              <th className={thRight}>Tickets</th>
              <th className={thRight}>Canteen</th>
              <th className={thRight}>Parking</th>
              <th className={thRight}>Other</th>
              <th className={thRight}>Collected</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          {screens.map((screen) => (
            <tbody key={screen.key}>
              {named && (
                <tr className="border-y border-line">
                  <th colSpan={6} scope="rowgroup" className="px-4 py-2 text-left text-sm font-semibold text-strong">
                    {withTheatre ? `${screen.place}, ${screen.name}` : screen.name} <span className="ml-1 font-normal text-faint">{shows(screen.shows.length)}</span>
                  </th>
                  <td className={`${tdRight} font-semibold !text-strong`}>{rs(sum(screen.shows, (s) => s.income))}</td>
                  <td />
                </tr>
              )}
              {screen.shows.map((s) => {
                const tooMany = overSeats(s);
                return (
                  <Fragment key={s.id}>
                    <tr onClick={() => setOpen(open === s.id ? "" : s.id)} className="cursor-pointer border-b border-line hover:bg-muted">
                      <td className={td}>
                        <button aria-expanded={open === s.id} className="text-left font-medium text-strong">{clock(s.time)}</button>
                        <div className="text-xs text-faint">{s.label}</div>
                      </td>
                      <td className={td}>
                        {s.movieName}
                        {s.status === "SENT_BACK" && s.note && <div className="text-xs text-rose-700 dark:text-rose-300">{s.note}</div>}
                      </td>
                      {s.reason ? (
                        <td colSpan={5} className={`${td} text-right italic`}>Didn&apos;t run: {s.reason}</td>
                      ) : (
                        <>
                          <td className={tdRight}>
                            {rs(s.ticketTotal)}
                            <div className={`text-xs ${tooMany ? `font-medium ${amber}` : "text-faint"}`}>
                              {count(ticketsSold(s.tickets))} {tooMany ? `sold, only ${count(s.seats)} seats` : s.seats ? `of ${count(s.seats)} seats` : "sold"}
                            </div>
                          </td>
                          <td className={tdRight}>{rs(s.canteenTotal)}</td>
                          <td className={tdRight}>
                            {rs(s.parkingTotal)}
                            {parkingOverSlots(s.parking).length > 0 && <div className={`text-xs font-medium ${amber}`}>Above spaces</div>}
                          </td>
                          <td className={tdRight}>{rs(s.otherTotal)}</td>
                          <td className={`${tdRight} font-semibold text-strong`}>{rs(s.income)}</td>
                        </>
                      )}
                      <td className={td}><StatusBadge status={s.status} /></td>
                    </tr>
                    {open === s.id && (
                      <tr className="border-b border-line bg-muted">
                        <td colSpan={8} className="px-4 py-4">
                          <ShowDetails show={s} runs={runs} busy={busy} onDecide={onDecide} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          ))}
          {rows.length > 1 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={2} className={`${td} text-strong`}>Total</td>
                <td className={`${tdRight} !text-strong`}>{rs(sum(rows, (s) => s.ticketTotal))}</td>
                <td className={`${tdRight} !text-strong`}>{rs(sum(rows, (s) => s.canteenTotal))}</td>
                <td className={`${tdRight} !text-strong`}>{rs(sum(rows, (s) => s.parkingTotal))}</td>
                <td className={`${tdRight} !text-strong`}>{rs(sum(rows, (s) => s.otherTotal))}</td>
                <td className={`${tdRight} !text-strong`}>{rs(sum(rows, (s) => s.income))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
