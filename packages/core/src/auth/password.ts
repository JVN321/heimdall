import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * scrypt with a per-password salt, stored as `scrypt$<salt>$<hash>`.
 * Passkeys are the primary auth path; this is the bootstrap/email fallback.
 */
export function hashPassword(password: string): string {
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
