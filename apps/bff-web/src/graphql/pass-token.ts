import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Reservation pass tokens.
 *
 * A pass is a QR payload of the form `hd1:<reservationId>:<expEpoch>:<hexMac>`.
 * The MAC binds the reservation, the owning account and the property, so a pass
 * cannot be moved between guests or properties. The token is stateless — replay
 * protection lives in the existing atomic `CHECKED_IN` transition in core.
 *
 * The secret is read once at module load. `PASS_TOKEN_SECRET` is the production
 * override; the fallback is intentionally dev-only (documented in .env.example).
 */
const VERSION = "hd1";
const TTL_SECONDS = 24 * 60 * 60;

const SECRET =
  process.env.PASS_TOKEN_SECRET ??
  process.env.QR_SIGNING_SECRET ??
  "heimdall-dev-pass-secret";

export type PassClaims = {
  reservationId: string;
  accountId: string;
  propertyId: string;
};

export type PassVerdict =
  | { ok: true; expiresAt: Date }
  | { ok: false; reason: "malformed" | "expired" | "invalid" };

function mac(claims: PassClaims, expEpoch: number): string {
  return createHmac("sha256", SECRET)
    .update(`${claims.reservationId}|${claims.accountId}|${claims.propertyId}|${expEpoch}`)
    .digest("hex");
}

export function issuePassToken(claims: PassClaims, now: Date = new Date()): {
  token: string;
  expiresAt: Date;
} {
  const expEpoch = Math.floor(now.getTime() / 1000) + TTL_SECONDS;
  const token = `${VERSION}:${claims.reservationId}:${expEpoch}:${mac(claims, expEpoch)}`;
  return { token, expiresAt: new Date(expEpoch * 1000) };
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function verifyPassToken(
  token: string,
  claims: PassClaims,
  now: Date = new Date(),
): PassVerdict {
  const parts = token.trim().split(":");
  if (parts.length !== 4) return { ok: false, reason: "malformed" };
  const [version, reservationId, expRaw, presented] = parts;
  if (version === undefined || reservationId === undefined || expRaw === undefined || presented === undefined) {
    return { ok: false, reason: "malformed" };
  }
  if (version !== VERSION || reservationId !== claims.reservationId) {
    return { ok: false, reason: "invalid" };
  }
  const expEpoch = Number(expRaw);
  if (!Number.isInteger(expEpoch) || expEpoch <= 0) return { ok: false, reason: "malformed" };
  if (expEpoch * 1000 < now.getTime()) return { ok: false, reason: "expired" };
  if (!safeEqualHex(presented, mac(claims, expEpoch))) return { ok: false, reason: "invalid" };
  return { ok: true, expiresAt: new Date(expEpoch * 1000) };
}
