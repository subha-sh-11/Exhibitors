// How full shows were: tickets sold against the seats their screens have.

/** Shows added up: the seats they had, and the tickets sold at them. A show at a screen with no seats set is in neither. */
export type SeatSums = { seats: number; seated: number };

/** The part of the seats that sold, in % to one decimal. Null when the seats aren't known. */
export const filledPct = ({ seats, seated }: SeatSums): number | null => (seats > 0 ? Math.round((seated * 1000) / seats) / 10 : null);

/** "41%" as a page shows it, or a dash. */
export function filledText(s: SeatSums): string {
  const pct = filledPct(s);
  return pct === null ? "—" : `${Math.round(pct)}%`;
}
