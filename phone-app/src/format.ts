// Indian-style grouping (1,23,45,678) without relying on Intl support.
export function inr(n: number): string {
  const [whole, frac] = Math.abs(n).toFixed(2).split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = rest ? `${rest},${last3}` : last3;
  const cents = frac === "00" ? "" : `.${frac}`;
  return `${n < 0 ? "-" : ""}₹${grouped}${cents}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function time(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const year = d.getFullYear() === today.getFullYear() ? "" : ` ${d.getFullYear()}`;
  const base = `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
  if (same(d, today)) return `Today · ${base}`;
  if (same(d, tomorrow)) return `Tomorrow · ${base}`;
  return base;
}

export function dateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${time(iso)}`;
}

const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** e.g. "Wednesday, 28 October" */
export function longDate(d = new Date()): string {
  return `${LONG_DAYS[d.getDay()]}, ${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`;
}

/** "2025-09-26" → "26 Sep" (adds the year when it isn't this year). */
export function shortDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const year = y === new Date().getFullYear() ? "" : ` ${y}`;
  return `${d} ${MONTHS[m - 1]}${year}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "14:30" → "2:30 PM" */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}

/** "2:30 pm", "14:30", "9 pm" → "14:30"; null when it can't be read. */
export function parseClock(text: string): string | null {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === "pm" ? 12 : 0);
  } else if (h > 23) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** "2025-09-25" → a local Date at midday (safe from time-zone edges). */
export function fromDay(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

/** "2025-09-25", 1 → "2025-09-26" */
export function shiftDay(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2025-09-25", "2025-09-28" → 3 */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** "2025-09-25" → "Thu, 25 Sep" */
export function weekdayDay(day: string): string {
  const d = fromDay(day);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** 8507 → "8,507" (Indian grouping) */
export function count(n: number): string {
  return inr(n).replace("₹", "");
}

/** Rupees being typed, kept as digits, shown with Indian commas: "125000" → "1,25,000". */
export const typedRupees = (digits: string) => (digits ? count(Number(digits)) : "");
