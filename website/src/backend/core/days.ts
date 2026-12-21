// Days and times in India, whatever time zone the server runs in.

/** Today in India. */
export const todayInIndia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date()
  );

/** The time in India now, as 14:05. */
export const clockInIndia = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());

/** Whether a show on this day, at a time such as 21:30, is still to start. */
export const startsLater = (day: string, time: string | null) =>
  day > todayInIndia() || (day === todayInIndia() && !!time && time > clockInIndia());

/** A day some days after this one, or before it. */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
