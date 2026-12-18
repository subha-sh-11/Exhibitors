// Money, dates and times as the office reads them.

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const paise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const count = (n: number) => whole.format(n);
/** ₹1,250, or ₹1,250.50 when there are paise. */
export const rs = (n: number) => `${n < 0 ? "-" : ""}₹${(Number.isInteger(n) ? whole : paise).format(Math.abs(n))}`;
/** ₹12.5K, ₹3.4L, ₹1.2Cr, for a chart's axis. */
export function shortRs(n: number) {
  const cut = (v: number) => String(Math.round(v * 10) / 10);
  if (n >= 1e7) return `₹${cut(n / 1e7)}Cr`;
  if (n >= 1e5) return `₹${cut(n / 1e5)}L`;
  if (n >= 1e4) return `₹${cut(n / 1e3)}K`;
  return rs(n);
}

/** "14:00" as 2:00 pm. */
export function clock(time: string | null) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

const at = (day: string) => new Date(`${day}T12:00:00Z`);
/** "2026-12-16" as Wed, 16 Dec 2026. */
export const dayLabel = (day: string) =>
  at(day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "2026-12-16" as 16 Dec. */
export const shortDay = (day: string) => at(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Today in India, or some days before or after it, as YYYY-MM-DD. */
export function indiaDay(offset = 0) {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
