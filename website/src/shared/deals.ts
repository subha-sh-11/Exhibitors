// What a booking owes the distributor. No database, so the server, the pages
// and the tests (npm test) all work it out the same way.

import { round2 } from "./money.ts";

/**
 * share: the distributor gets a percentage of the nett, usually falling each week.
 * rent:  the theatre keeps its rent, and the distributor gets the rest of the nett.
 * fixed: the theatre pays one amount for the run, whatever it collects.
 */
export type DealKind = "share" | "rent" | "fixed";
export type Terms = {
  kind: DealKind;
  /** share: week 1, week 2… The last one carries on for later weeks. */
  weekShares: number[];
  /** share: the least the distributor gets for the run. 0 when there's none. */
  guarantee: number;
  /** rent: what the theatre keeps. */
  rent: number;
  rentPer: "day" | "week";
  /** fixed: the amount for the whole run. */
  fixed: number;
  /** GST the distributor adds to the film hire, in percent. */
  gstRate: number;
};

/** One day's ticket collection. nett is what's shared: the gross less its GST and the maintenance charge. */
export type DayCollection = { date: string; gross: number; gst: number; nett: number };

export type HireLine = {
  /** 0 is the amount owed from the start: a guarantee or a fixed hire. */
  week: number;
  date: string;
  days: number;
  gross: number;
  nett: number;
  /** How it was worked out, such as "52.5% of nett". */
  basis: string;
  hire: number;
  gst: number;
  total: number;
};
export type Working = { lines: HireLine[]; gross: number; nett: number; hire: number; gst: number; total: number };

const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const rupees = (n: number) => `₹${money.format(n)}`;

const dayNumber = (day: string) => Date.parse(`${day}T12:00:00Z`) / 86_400_000;
/** The week of the run a day falls in. The booking's first day starts week 1. */
export const weekOf = (startsOn: string, day: string) => Math.floor((dayNumber(day) - dayNumber(startsOn)) / 7) + 1;
export const shareOf = (terms: Terms, week: number) =>
  terms.weekShares[Math.min(week, terms.weekShares.length) - 1] ?? 0;

/** The terms in a few words, as they'd be written on a booking. */
export function termsText(t: Terms): string {
  if (t.kind === "fixed") return `Fixed hire ${rupees(t.fixed)}`;
  if (t.kind === "rent") return `Theatre rent ${rupees(t.rent)} a ${t.rentPer}`;
  const shares = `${t.weekShares.map((s) => `${s}%`).join(" – ")} of nett`;
  return t.guarantee ? `${shares}, minimum guarantee ${rupees(t.guarantee)}` : shares;
}

/**
 * The film hire so far, week by week. A guarantee or a fixed hire is owed from the first day.
 * After that a share only adds to it once the weeks' shares together pass the guarantee.
 */
export function workOut(terms: Terms, startsOn: string, days: DayCollection[], today: string): Working {
  const lines: HireLine[] = [];
  const add = (line: Omit<HireLine, "gst" | "total">) => {
    const gst = round2((line.hire * terms.gstRate) / 100);
    lines.push({ ...line, gst, total: round2(line.hire + gst) });
  };
  const floor = terms.kind === "fixed" ? terms.fixed : terms.kind === "share" ? terms.guarantee : 0;
  if (floor > 0 && startsOn <= today) {
    const basis = terms.kind === "fixed" ? "Fixed hire" : "Minimum guarantee";
    add({ week: 0, date: startsOn, days: 0, gross: 0, nett: 0, basis, hire: floor });
  }

  const weeks = new Map<number, DayCollection[]>();
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const week = weekOf(startsOn, d.date);
    weeks.set(week, [...(weeks.get(week) ?? []), d]);
  }
  let shares = 0;
  for (const [week, list] of weeks) {
    const gross = round2(list.reduce((n, d) => n + d.gross, 0));
    const nett = round2(list.reduce((n, d) => n + d.nett, 0));
    let hire = 0;
    let basis = "Covered by the fixed hire";
    if (terms.kind === "share") {
      const before = Math.max(floor, shares);
      const share = round2((nett * shareOf(terms, week)) / 100);
      shares = round2(shares + share);
      hire = round2(Math.max(floor, shares) - before);
      basis = `${shareOf(terms, week)}% of nett${hire === share ? "" : `, ${rupees(share)}, less the guarantee`}`;
    } else if (terms.kind === "rent") {
      const rent = round2(terms.rentPer === "day" ? terms.rent * list.length : (terms.rent * list.length) / 7);
      hire = round2(nett - rent);
      basis = `Nett less ${rupees(rent)} rent`;
    }
    add({ week, date: list[list.length - 1].date, days: list.length, gross, nett, basis, hire });
  }

  const sum = (key: "gross" | "nett" | "hire" | "gst" | "total") => round2(lines.reduce((n, l) => n + l[key], 0));
  return { lines, gross: sum("gross"), nett: sum("nett"), hire: sum("hire"), gst: sum("gst"), total: sum("total") };
}

export const PAYMENT_MODES = ["Bank transfer", "UPI", "Cheque", "Cash", "Adjustment"];
