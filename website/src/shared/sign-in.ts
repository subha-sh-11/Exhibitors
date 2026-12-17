// What people type to sign in.

export const MIN_PASSWORD = 8;

/** An office username is an email. The part after the @ is added when only the first part is typed. */
export function officeEmail(typed: string): string {
  const name = typed.trim().toLowerCase().replace(/\s+/g, "");
  return name && !name.includes("@") ? `${name}@svf.in` : name;
}
