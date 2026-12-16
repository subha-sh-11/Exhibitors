import crypto from "crypto";

// Users' passwords, kept as scrypt hashes.
export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.includes(":")) return false;
  const [s, h] = stored.split(":");
  const hh = crypto.scryptSync(String(password), s, 64).toString("hex");
  const a = Buffer.from(h, "hex");
  const b = Buffer.from(hh, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Hash a password as "saltHex:hashHex" (same scheme verifyPassword expects).
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
