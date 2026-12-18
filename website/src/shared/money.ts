/** To the paisa. Every amount is rounded with this, on the server and on the pages. */
// The tiny nudge keeps a half paisa, such as 1.005, from rounding down.
export const round2 = (n: number) => (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-7)) / 100 || 0;
