/** A password that's easy to read out: no 0, O, 1, l or I. */
export function newPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint32Array(10))].map((n) => letters[n % letters.length]).join("");
}
