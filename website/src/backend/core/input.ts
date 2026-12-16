import { round2 } from "@/shared/money";
import { Problem } from "./problem";

// Reading what a page or the phone app sent. Each of these gives back a clean value, or a Problem that says what to fix.

/** Text with its spaces tidied, cut to a length. */
export const words = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const MAX_AMOUNT = 1_000_000_000;
/** An amount in rupees. Empty counts as 0. */
export function readMoney(v: unknown, what: string): number {
  if (v === "" || v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+(\.\d{1,2})?$/.test(v.trim()) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > MAX_AMOUNT) throw new Problem(`${what} must be an amount, such as 12500 or 12500.50.`);
  return round2(n);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Checks a YYYY-MM-DD date, and that the day exists. */
export function isoDate(v: unknown): string {
  const s = String(v ?? "");
  const d = new Date(`${s}T12:00:00Z`);
  if (!DATE.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new Problem("Choose a valid date.");
  }
  return s;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isClock = (v: unknown): v is string => typeof v === "string" && CLOCK.test(v);
