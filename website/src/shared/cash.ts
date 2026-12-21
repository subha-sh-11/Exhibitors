// The cash book's rules, shared by the server and the pages. No server-only imports.

import { MAX_AMOUNT, readAmount, type Result } from "./lines.ts";
import { round2 } from "./money.ts";

/** What money goes out of a theatre for. The phone app has the same list, in src/api.ts. */
export const MONEY_OUT = [
  { key: "wages", title: "Staff wages" },
  { key: "electricity", title: "Electricity" },
  { key: "canteen", title: "Canteen stock" },
  { key: "repairs", title: "Repairs and diesel" },
  { key: "office", title: "Handed to the office" },
  { key: "other", title: "Other" },
] as const;
export type MoneyOutKind = (typeof MONEY_OUT)[number]["key"];

export const kindTitle = (kind: string) => MONEY_OUT.find((k) => k.key === kind)?.title ?? "Other";

/**
 * A theatre's cash over a day, or several. collected is everything its shows took, online the part of it
 * that never was cash, and closing what should be left at the theatre.
 */
export type Cash = { opening: number; collected: number; online: number; cashIn: number; moneyOut: number; closing: number };

export function cashOf(opening: number, collected: number, online: number, moneyOut: number): Cash {
  const cashIn = round2(collected - online);
  return { opening, collected, online, cashIn, moneyOut, closing: round2(opening + cashIn - moneyOut) };
}

/** What was typed for money going out, but its day. */
export function readMoneyOut(body: Record<string, unknown>): Result<{ amount: number; kind: MoneyOutKind; note: string }> {
  const kind = MONEY_OUT.find((k) => k.key === body.kind)?.key;
  if (!kind) return { ok: false, error: "Choose what the money was for." };
  const amount = readAmount(body.amount, "The amount");
  if (!amount.ok) return amount;
  if (!amount.value) return { ok: false, error: `Enter the amount, from ₹1 to ₹${MAX_AMOUNT.toLocaleString("en-IN")}.` };
  const note = String(body.note ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (kind === "other" && !note) return { ok: false, error: "Write a note saying what it was for." };
  return { ok: true, value: { amount: amount.value, kind, note } };
}
