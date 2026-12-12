import { createHmac, timingSafeEqual } from "node:crypto";

import type { AccountRole } from "./types.js";

export type SessionClaims = {
  accountId: string;
  role: AccountRole;
  propertyId: string | null;
  /** Unix seconds. */
  exp: number;
};

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

export function signSession(claims: SessionClaims, secret: string): string {
  const payload = b64url(JSON.stringify(claims));
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

/** Constant-time verification. Returns null for any malformed or expired token. */
export function verifySession(token: string, secret: string, now = Date.now()): SessionClaims | null {
  const [payload, provided] = token.split(".");
  if (!payload || !provided) return null;

  const expected = signature(payload, secret);
  const actual = Buffer.from(provided, "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  let claims: SessionClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionClaims;
  } catch {
    return null;
  }

  if (
    typeof claims.accountId !== "string" ||
    typeof claims.role !== "string" ||
    typeof claims.exp !== "number"
  ) {
    return null;
  }
  if (claims.exp * 1000 <= now) return null;

  return claims;
}

export function sessionCookie(token: string, maxAgeSeconds: number): string {
  return `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}
