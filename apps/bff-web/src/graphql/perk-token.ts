import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Perk voucher tokens.
 *
 * A voucher QR is `hp1:<redemptionId>:<expEpoch>:<hexMac>`. The MAC binds the
 * redemption, its member and its perk, plus the expiry the row already holds —
 * so a token cannot be moved to another voucher, another member or extended by
 * editing the payload. Like the reservation pass, the token is stateless and
 * the one-shot guard is the atomic `ISSUED -> REDEEMED` transition in core.
 *
 * The seven-day TTL is applied once at issuance (core `REDEMPTION_TTL_DAYS`)
 * and stored on the redemption; signing here always reuses that stored expiry,
 * so the QR and the row can never disagree.
 *
 * The secret is read once at module load (the same shape as `pass-token.ts`).
 * `PERK_TOKEN_SECRET` is the production override; the chain falls back to the
 * pass/QR secrets so an existing deployment keeps working, and the last resort
 * is intentionally dev-only (documented in .env.example).
 */
const VERSION = "hp1";

const SECRET =
  process.env.PERK_TOKEN_SECRET ??
  process.env.PASS_TOKEN_SECRET ??
  process.env.QR_SIGNING_SECRET ??
  "heimdall-dev-perk-secret";

export type PerkClaims = {
  redemptionId: string;
  accountId: string;
  perkId: string;
};

export type PerkVerdict =
  { ok: true; expiresAt: Date } | { ok: false; reason: "malformed" | "expired" | "invalid" };

export type ParsedPerkToken = {
  redemptionId: string;
  expEpoch: number;
};

function epochOf(expiresAt: Date): number {
  return Math.floor(expiresAt.getTime() / 1000);
}

function mac(claims: PerkClaims, expEpoch: number): string {
  return createHmac("sha256", SECRET)
    .update(`${claims.redemptionId}|${claims.accountId}|${claims.perkId}|${expEpoch}`)
    .digest("hex");
}

/**
 * Signs against the redemption row's stored expiry. Callers must never mint a
 * fresh TTL on read: the QR and the row must agree or staff validation fails.
 */
export function issuePerkToken(claims: PerkClaims, expiresAt: Date): string {
  const expEpoch = epochOf(expiresAt);
  return `${VERSION}:${claims.redemptionId}:${expEpoch}:${mac(claims, expEpoch)}`;
}

export function parsePerkToken(token: string): ParsedPerkToken | null {
  const parts = token.trim().split(":");
  if (parts.length !== 4) return null;
  const [version, redemptionId, expRaw] = parts;
  if (version !== VERSION || !redemptionId || expRaw === undefined) return null;
  const expEpoch = Number(expRaw);
  if (!Number.isInteger(expEpoch) || expEpoch <= 0) return null;
  return { redemptionId, expEpoch };
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function verifyPerkToken(
  token: string,
  claims: PerkClaims,
  expiresAt: Date,
  now: Date = new Date(),
): PerkVerdict {
  const parts = token.trim().split(":");
  if (parts.length !== 4) return { ok: false, reason: "malformed" };
  const [version, redemptionId, expRaw, presented] = parts;
  if (
    version === undefined ||
    redemptionId === undefined ||
    expRaw === undefined ||
    presented === undefined
  ) {
    return { ok: false, reason: "malformed" };
  }
  if (version !== VERSION || redemptionId !== claims.redemptionId) {
    return { ok: false, reason: "invalid" };
  }
  const expEpoch = Number(expRaw);
  if (!Number.isInteger(expEpoch) || expEpoch <= 0) return { ok: false, reason: "malformed" };

  // The presented expiry must be the one the row stores, otherwise an attacker
  // could keep a used voucher "valid" by pushing the epoch forward.
  if (expEpoch !== epochOf(expiresAt)) return { ok: false, reason: "invalid" };
  if (expEpoch * 1000 < now.getTime()) return { ok: false, reason: "expired" };
  if (!safeEqualHex(presented, mac(claims, expEpoch))) return { ok: false, reason: "invalid" };
  return { ok: true, expiresAt: new Date(expEpoch * 1000) };
}
